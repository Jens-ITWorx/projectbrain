"""Local safety/transaction tests; these do NOT attest a live Docker topology."""
import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location('release_owner', Path(__file__).with_name('projectbrain-release-owner.py'))
owner = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(owner)
OLD = 'a' * 64
NEW = 'b' * 64
OLD_IMAGE = 'sha256:' + '1' * 64
NEW_IMAGE = 'sha256:' + '2' * 64


def baseline():
    return {'Id': OLD, 'Name': '/projectbrain', 'Image': OLD_IMAGE,
            'Config': {'Image': 'projectbrain-unraid:previous', 'Env': ['POSTGRES_USER=projectbrain', 'POSTGRES_DB=projectbrain', 'PROJECTBRAIN_APPOPS_MCP_TOKEN=never-print-this'],
                       'Labels': {owner.REVISION: '3' * 40}, 'Cmd': ['sh', '/usr/local/bin/projectbrain-unraid-entrypoint.sh'], 'Entrypoint': ['docker-entrypoint.sh']},
            'HostConfig': {'NetworkMode': 'bridge', 'RestartPolicy': {'Name': 'unless-stopped', 'MaximumRetryCount': 0},
                           'PortBindings': {'80/tcp': [{'HostIp': '', 'HostPort': '1209'}]}, 'Memory': 2147483648},
            'Mounts': [{'Type': 'bind', 'Source': '/mnt/pool/appdata/projectbrain', 'Destination': owner.DATA, 'RW': True}],
            'NetworkSettings': {'Networks': {'bridge': {'Aliases': None, 'DriverOpts': None, 'IPAMConfig': None}}},
            'State': {'Running': True}}


class Crash(BaseException):
    pass


class FakeDocker:
    """Inject termination after any mutation, including successful uncertain create."""
    def __init__(self, fail_at=None, extra_env=False):
        self.containers = {OLD: baseline()}
        self.count = 0
        self.fail_at = fail_at
        self.events = []
        self.extra_env = extra_env

    def changed(self, event):
        self.events.append(event)
        self.count += 1
        if self.count == self.fail_at:
            raise Crash()

    def inspect(self, identifier='projectbrain'):
        if identifier == 'projectbrain':
            return copy.deepcopy(next(item for item in self.containers.values() if item['Name'] == '/projectbrain'))
        return copy.deepcopy(self.containers[identifier])

    def image(self, identifier):
        return {'Id': identifier, 'Config': {'Labels': {owner.REVISION: '4' * 40}, 'Env': ['NEW_DEFAULT=ok'] if self.extra_env else []}}

    def action(self, identifier, action):
        self.containers[identifier]['State']['Running'] = action == 'start'
        self.changed((identifier, action))

    def rename(self, identifier, name):
        assert not any(item['Name'] == '/' + name for item in self.containers.values())
        self.containers[identifier]['Name'] = '/' + name
        self.changed((identifier, 'rename', name))

    def restart_policy(self, identifier, policy):
        self.containers[identifier]['HostConfig']['RestartPolicy'] = copy.deepcopy(policy)
        self.changed((identifier, 'restart_policy', policy))

    def create(self, name, config):
        assert name == 'projectbrain'
        actual = baseline()
        actual.update(Id=NEW, Name='/' + name, Image=config['Image'], State={'Running': False})
        actual['Config'] = {key: copy.deepcopy(value) for key, value in config.items() if key not in ('HostConfig', 'NetworkingConfig')}
        if self.extra_env:
            actual['Config']['Env'].append('NEW_DEFAULT=ok')
        actual['HostConfig'] = copy.deepcopy(config['HostConfig'])
        self.containers[NEW] = actual
        self.changed((NEW, 'create'))
        return NEW

    def request(self, method, path):
        assert (method, path) == ('GET', '/containers/json?all=true')
        return [{'Id': item['Id'], 'Names': [item['Name']]} for item in self.containers.values()]


class ReleaseOwnerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.packet = Path(self.temp.name)
        self.policy = {'attempt': 'd' * 12, 'image': NEW_IMAGE, 'revision': '4' * 40,
                       'baseline_id': OLD, 'baseline_fingerprint': owner.fingerprint(baseline()),
                       'source_review': {'pr': 123, 'merged_revision': '4' * 40, 'evidence_sha256': '5' * 64}}
        self.private = patch.object(owner, 'private_file')
        self.private.start()
        self.addCleanup(self.private.stop)
        owner.save(self.packet / 'baseline.json', baseline())

    def promote(self, docker):
        with patch.object(owner, 'promotion_gate'), patch.object(owner, 'healthy', return_value={'status': 'ready'}):
            owner.promote(docker, self.policy, self.packet)

    def recover(self, docker):
        with patch.object(owner, 'writer_owner'), patch.object(owner, 'healthy', return_value={'status': 'ready'}):
            owner.recover(docker, self.policy, self.packet)

    def test_refuses_foreign_storage_privilege_network_and_entrypoint(self):
        changes = [lambda s: s['Mounts'][0].update(Source='/mnt/pool/appdata/other'),
                   lambda s: s['Mounts'].append({'Source': '/var/run/docker.sock'}),
                   lambda s: s['HostConfig'].update(Privileged=True),
                   lambda s: s['HostConfig'].update(NetworkMode='host'),
                   lambda s: s['Config'].update(Cmd=['sh', '-c', 'unexpected']),
                   lambda s: s['Config']['Env'].append('PROJECTBRAIN_USE_EXTERNAL_DATABASE=true'),
                   lambda s: s['NetworkSettings']['Networks']['bridge'].update(IPAMConfig={'IPv4Address': '1.2.3.4'})]
        for change in changes:
            with self.subTest(change=change):
                snapshot = baseline()
                change(snapshot)
                with self.assertRaises(ValueError):
                    owner.topology(snapshot)

    def test_drill_has_no_live_mount_network_or_inherited_credentials(self):
        config = owner.drill_config(baseline(), NEW_IMAGE, '/isolated/drill')
        self.assertEqual(config['HostConfig']['NetworkMode'], 'none')
        self.assertEqual(config['HostConfig']['Binds'], ['/isolated/drill:' + owner.DATA + ':rw'])
        self.assertNotIn('never-print-this', json.dumps(config))
        self.assertNotIn('APPOPS', json.dumps(config))
        self.assertEqual(config['HostConfig']['RestartPolicy']['Name'], 'no')

    def test_config_preserves_resources_ingress_and_mounts(self):
        snapshot = baseline()
        config = owner.production_config(snapshot, NEW_IMAGE, self.policy['revision'], owner.digest(self.policy))
        self.assertEqual(config['HostConfig'], snapshot['HostConfig'])
        self.assertEqual(config['Env'], snapshot['Config']['Env'])
        self.assertEqual(snapshot['Config']['Image'], 'projectbrain-unraid:previous')

    def test_candidate_identity_accepts_docker_oom_default_but_rejects_disabled_killer(self):
        snapshot = baseline()
        snapshot['HostConfig']['OomKillDisable'] = None
        docker = FakeDocker()
        config = owner.production_config(snapshot, NEW_IMAGE, self.policy['revision'], owner.digest(self.policy))
        candidate = docker.inspect(docker.create('projectbrain', config))
        candidate['HostConfig']['OomKillDisable'] = False
        owner.candidate_configuration(candidate, snapshot, self.policy, docker.image(NEW_IMAGE))
        candidate['HostConfig']['OomKillDisable'] = True
        with self.assertRaisesRegex(ValueError, 'storage/host configuration drifted'):
            owner.candidate_identity(candidate, snapshot, self.policy)

    def test_stale_baseline_and_missing_gate_never_mutate(self):
        docker = FakeDocker()
        docker.containers[OLD]['Config']['Env'].append('DRIFT=true')
        with patch.object(owner, 'promotion_gate'), self.assertRaisesRegex(ValueError, 'drifted'):
            owner.promote(docker, self.policy, self.packet)
        self.assertEqual(docker.events, [])
        docker = FakeDocker()
        with patch.object(owner, 'promotion_gate', side_effect=ValueError('no handoff')), self.assertRaisesRegex(ValueError, 'no handoff'):
            owner.promote(docker, self.policy, self.packet)
        self.assertEqual(docker.events, [])

    def test_promotion_disables_original_autostart_before_candidate_start(self):
        docker = FakeDocker()
        self.promote(docker)
        self.assertEqual(docker.events[0][1], 'restart_policy')
        self.assertFalse(docker.containers[OLD]['State']['Running'])
        self.assertEqual(docker.containers[OLD]['HostConfig']['RestartPolicy']['Name'], 'no')
        self.assertTrue(docker.containers[NEW]['State']['Running'])
        self.assertEqual(owner.load(self.packet / 'transaction.json')['phase'], 'runtime_ready')

    def test_all_promotion_mutation_crashes_are_recoverable(self):
        for failure in range(1, 6):
            with self.subTest(failure=failure), tempfile.TemporaryDirectory() as directory:
                packet = Path(directory)
                owner.save(packet / 'baseline.json', baseline())
                docker = FakeDocker(fail_at=failure)
                with patch.object(owner, 'promotion_gate'), patch.object(owner, 'healthy', return_value={'status': 'ready'}), self.assertRaises(Crash):
                    owner.promote(docker, self.policy, packet)
                docker.fail_at = None
                with patch.object(owner, 'writer_owner'), patch.object(owner, 'healthy', return_value={'status': 'ready'}):
                    owner.recover(docker, self.policy, packet)
                    owner.recover(docker, self.policy, packet)
                self.assertEqual(docker.inspect()['Id'], OLD)
                self.assertTrue(docker.inspect()['State']['Running'])
                self.assertEqual(docker.inspect()['HostConfig']['RestartPolicy'], baseline()['HostConfig']['RestartPolicy'])
                if NEW in docker.containers:
                    self.assertFalse(docker.containers[NEW]['State']['Running'])
                    self.assertEqual(docker.containers[NEW]['HostConfig']['RestartPolicy']['Name'], 'no')

    def test_recovery_can_resume_after_each_of_its_mutations(self):
        for failure in range(1, 7):
            with self.subTest(failure=failure), tempfile.TemporaryDirectory() as directory:
                packet = Path(directory)
                owner.save(packet / 'baseline.json', baseline())
                docker = FakeDocker()
                with patch.object(owner, 'promotion_gate'), patch.object(owner, 'healthy', return_value={'status': 'ready'}):
                    owner.promote(docker, self.policy, packet)
                docker.count = 0
                docker.fail_at = failure
                with patch.object(owner, 'writer_owner'), patch.object(owner, 'healthy', return_value={'status': 'ready'}), self.assertRaises(Crash):
                    owner.recover(docker, self.policy, packet)
                docker.fail_at = None
                with patch.object(owner, 'writer_owner'), patch.object(owner, 'healthy', return_value={'status': 'ready'}):
                    owner.recover(docker, self.policy, packet)
                self.assertEqual(docker.inspect()['Id'], OLD)
                self.assertTrue(docker.inspect()['State']['Running'])

    def test_new_image_env_defaults_do_not_block_rollback(self):
        docker = FakeDocker(extra_env=True)
        self.promote(docker)
        self.recover(docker)
        self.assertEqual(docker.inspect()['Id'], OLD)

    def test_foreign_candidate_is_not_stopped(self):
        docker = FakeDocker()
        self.promote(docker)
        docker.containers[NEW]['Config']['Labels'][owner.OWNER_LABEL] = 'foreign'
        prior = list(docker.events)
        with self.assertRaisesRegex(ValueError, 'not this transaction'):
            self.recover(docker)
        self.assertEqual(docker.events, prior)

    def test_revoked_writer_prevents_recovery_mutations(self):
        docker = FakeDocker()
        self.promote(docker)
        prior = list(docker.events)
        with patch.object(owner, 'writer_owner', side_effect=ValueError('revoked')), self.assertRaisesRegex(ValueError, 'revoked'):
            owner.recover(docker, self.policy, self.packet)
        self.assertEqual(docker.events, prior)

    def test_stale_tmp_file_does_not_block_journal(self):
        (self.packet / 'transaction.tmp').write_text('crash residue')
        owner.journal(self.packet, self.policy, 'first')
        owner.journal(self.packet, self.policy, 'next')
        self.assertEqual(owner.load(self.packet / 'transaction.json')['phase'], 'next')

    def test_crash_before_atomic_replace_preserves_previous_state(self):
        owner.journal(self.packet, self.policy, 'first')
        with patch.object(owner.os, 'replace', side_effect=Crash), self.assertRaises(Crash):
            owner.journal(self.packet, self.policy, 'interrupted')
        self.assertEqual(owner.load(self.packet / 'transaction.json')['phase'], 'first')
        owner.journal(self.packet, self.policy, 'recovered')
        self.assertEqual(owner.load(self.packet / 'transaction.json')['phase'], 'recovered')

    def test_corrupt_backup_is_rejected(self):
        dump = self.packet / 'database.dump'
        dump.write_bytes(b'original')
        owner.save(self.packet / 'backup.json', {'sha256': owner.file_hash(dump), 'created_at': owner.time.time(), 'baseline_id': OLD, 'policy_sha256': owner.digest(self.policy)})
        dump.write_bytes(b'corrupted')
        with self.assertRaisesRegex(ValueError, 'checksum'):
            owner.backup_valid(self.packet, self.policy)

    def test_expired_backup_is_rejected(self):
        dump = self.packet / 'database.dump'
        dump.write_bytes(b'original')
        owner.save(self.packet / 'backup.json', {'sha256': owner.file_hash(dump), 'created_at': owner.time.time() - 3601, 'baseline_id': OLD, 'policy_sha256': owner.digest(self.policy)})
        with self.assertRaisesRegex(ValueError, 'older than'):
            owner.backup_valid(self.packet, self.policy, fresh=True)

    def test_prepare_captures_dump_metadata_without_production_mutations(self):
        docker = FakeDocker()
        def execute(identifier, command, stdout=None):
            self.assertEqual(identifier, OLD)
            if command[0] == 'psql':
                return b'{"version":"16.14","finished_migrations":24,"unfinished_migrations":0}'
            self.assertEqual(command[0], 'pg_dump')
            stdout.write(b'custom-dump')
        docker.execute = execute
        packet = self.packet / 'prepared'
        with patch.object(owner, 'headroom'):
            owner.prepare(docker, self.policy, packet)
        receipt = owner.backup_valid(packet, self.policy, fresh=True)
        self.assertEqual(receipt['database']['finished_migrations'], 24)
        self.assertEqual(docker.events, [])
        with patch.object(owner, 'headroom'), self.assertRaisesRegex(ValueError, 'already exists'):
            owner.prepare(docker, self.policy, packet)

    def test_low_disk_space_blocks_backup_before_creating_packet(self):
        docker = FakeDocker()
        docker.execute = lambda *args: b'1048576 /var/lib/projectbrain'
        packet = self.packet / 'prepared'
        usage = type('Usage', (), {'total': 100 * 1024**3, 'free': 12 * 1024**3})()
        with patch.object(owner.shutil, 'disk_usage', return_value=usage), self.assertRaisesRegex(ValueError, 'Insufficient free space'):
            owner.prepare(docker, self.policy, packet)
        self.assertFalse(packet.exists())
        self.assertEqual(docker.events, [])

    def test_stop_drill_handles_uncertain_create_and_ignores_other_projects(self):
        docker = FakeDocker()
        actual = baseline()
        actual.update(Id=NEW, Name='/projectbrain-drill-' + owner.digest(self.policy)[:12] + '-new', Image=NEW_IMAGE)
        actual['Config']['Labels'] = {'tech.itworx.projectbrain.release-drill': 'true'}
        actual['HostConfig'].update(NetworkMode='none', RestartPolicy={'Name': 'no'})
        actual['Mounts'][0]['Source'] = str(self.packet / 'drill-data')
        docker.containers[NEW] = actual
        other = copy.deepcopy(actual)
        other.update(Id='c' * 64, Name='/other-project')
        docker.containers[other['Id']] = other
        owner.stop_drill(docker, self.policy, self.packet)
        owner.stop_drill(docker, self.policy, self.packet)
        self.assertEqual(docker.events, [(NEW, 'stop?t=60')])
        self.assertTrue(docker.containers[OLD]['State']['Running'])
        self.assertTrue(docker.containers[other['Id']]['State']['Running'])

    def test_stop_drill_refuses_a_production_mount(self):
        docker = FakeDocker()
        actual = baseline()
        actual.update(Id=NEW, Name='/projectbrain-drill-' + owner.digest(self.policy)[:12] + '-new', Image=NEW_IMAGE)
        actual['Config']['Labels'] = {'tech.itworx.projectbrain.release-drill': 'true'}
        actual['HostConfig'].update(NetworkMode='none', RestartPolicy={'Name': 'no'})
        docker.containers[NEW] = actual
        with self.assertRaisesRegex(ValueError, 'storage drifted'):
            owner.stop_drill(docker, self.policy, self.packet)
        self.assertEqual(docker.events, [])

    def test_missing_or_unproven_operator_gate_is_rejected(self):
        with patch.object(owner, 'backup_valid', return_value={'sha256': 'd' * 64}), patch.object(owner, 'writer_owner'):
            proof = {'policy_sha256': owner.digest(self.policy), 'backup_sha256': 'd' * 64, 'candidate_then_previous_on_same_data': True,
                     'candidate_image': NEW_IMAGE, 'previous_image': OLD_IMAGE}
            owner.save(self.packet / 'drill.json', proof)
            acceptance = {'policy_sha256': owner.digest(self.policy), 'backup_sha256': 'd' * 64}
            owner.save(self.packet / 'acceptance.json', acceptance)
            with self.assertRaisesRegex(ValueError, 'authenticated_flow'):
                owner.promotion_gate(self.packet, self.policy)
            owner.save(self.packet / 'drill.json', {**proof, 'candidate_image': OLD_IMAGE})
            with self.assertRaisesRegex(ValueError, 'distinct candidate'):
                owner.promotion_gate(self.packet, self.policy)
            proof['policy_sha256'] = 'another-policy'
            owner.save(self.packet / 'drill.json', proof)
            with self.assertRaisesRegex(ValueError, 'Matching rollback drill'):
                owner.promotion_gate(self.packet, self.policy)

    def test_writer_handoff_is_required_and_checksum_bound(self):
        with patch.object(owner, 'ROOT', self.packet):
            transfer = {'project': 'projectbrain', 'executor': 'projectbrain-release-owner',
                        'appops_writer_disabled': True, 'policy_sha256': owner.digest(self.policy), 'baseline_id': OLD,
                        'issued_at': owner.time.time(), 'expires_at': owner.time.time() + 100,
                        'written_handoff_sha256': 'f' * 64}
            owner.save(self.packet / 'writer-transfer.json', transfer)
            (self.packet / 'written-handoff.txt').write_text('written handoff')
            with self.assertRaisesRegex(ValueError, 'checksum mismatch'):
                owner.writer_owner(self.policy, fresh=True)
            transfer['written_handoff_sha256'] = owner.file_hash(self.packet / 'written-handoff.txt')
            owner.save(self.packet / 'writer-transfer.json', transfer)
            owner.writer_owner(self.policy, fresh=True)
            transfer['expires_at'] = owner.time.time() - 1
            owner.save(self.packet / 'writer-transfer.json', transfer)
            with self.assertRaisesRegex(ValueError, 'expired'):
                owner.writer_owner(self.policy, fresh=True)
            owner.writer_owner(self.policy)  # Recovery is independent of the promotion window.
            transfer['appops_writer_disabled'] = False
            owner.save(self.packet / 'writer-transfer.json', transfer)
            with self.assertRaisesRegex(ValueError, 'Exclusive writer'):
                owner.writer_owner(self.policy)

    def test_readiness_checks_database_and_worker_even_for_http_200(self):
        valid = {'service': 'projectbrain-api', 'dataSource': 'database', 'status': 'degraded',
                 'database': {'required': True, 'reachable': True, 'provider': 'postgresql'},
                 'analysisWorker': {'status': 'ready'}, 'autonomyExecutor': {'status': 'unavailable'},
                 'checks': [{'id': 'database-connection', 'status': 'pass'}, {'id': 'autonomy-executor', 'status': 'warn'}]}
        self.assertEqual(owner.readiness_ok(json.dumps({'data': valid}))['autonomy_executor'], 'unavailable')
        changes = [lambda d: d.update(status='blocked'), lambda d: d['database'].update(reachable=False),
                   lambda d: d['analysisWorker'].update(status='unavailable'), lambda d: d.update(dataSource='fixture'),
                   lambda d: d.update(service='other'), lambda d: d['checks'].append({'status': 'fail'}),
                   lambda d: d.update(checks=[])]
        for change in changes:
            with self.subTest(change=change):
                invalid = copy.deepcopy(valid)
                change(invalid)
                with self.assertRaises(ValueError):
                    owner.readiness_ok(json.dumps({'data': invalid}))


if __name__ == '__main__':
    unittest.main()
