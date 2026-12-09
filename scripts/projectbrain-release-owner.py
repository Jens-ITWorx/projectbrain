#!/usr/bin/env python3
"""ProjectBrain-only release executor. No AppOps, Git, queue or remote API calls.

Run the installed, root-owned copy using the fixed private policy directory.
See the operator recovery runbook. A prepared packet is NOT permission to promote.
"""
import argparse
import copy
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import stat
import subprocess
import sys
import tarfile
import time

ROOT = Path('/mnt/projectbrain-release-owner')
DATA = '/var/lib/projectbrain'
NAME = 'projectbrain'
SHA = re.compile(r'[0-9a-f]{40}\Z')
IMAGE = re.compile(r'sha256:[0-9a-f]{64}\Z')
CID = re.compile(r'[0-9a-f]{64}\Z')
REVISION = 'org.opencontainers.image.revision'
OWNER_LABEL = 'tech.itworx.projectbrain.release-policy'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


def file_hash(path):
    with open(path, 'rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def private_file(path):
    """Neither the release account nor the application may rewrite policy/evidence."""
    for parent in [path, *path.parents]:
        info = parent.lstat()
        require(not stat.S_ISLNK(info.st_mode), 'Symlink in trusted path')
        require(info.st_uid == 0 and not info.st_mode & 0o022, 'Trusted path must be root-owned and not group/world writable')
    require(stat.S_ISREG(path.stat().st_mode), 'Expected a regular private file')
    require(not path.stat().st_mode & 0o077, 'Private file must have mode 0600')


def save(path, value):
    temporary = path.with_name(path.name + '.' + secrets.token_hex(12) + '.tmp')
    # A stranded temporary file must never prevent recovery after a crash.
    fd = os.open(temporary, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    with os.fdopen(fd, 'w') as stream:
        json.dump(value, stream, sort_keys=True)
        stream.flush()
        os.fsync(stream.fileno())
    os.replace(temporary, path)
    if os.name == 'posix':
        directory = os.open(path.parent, os.O_RDONLY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)


def load(path):
    private_file(path)
    return json.loads(path.read_text())


class UnixConnection(http.client.HTTPConnection):
    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.settimeout(self.timeout)
        self.sock.connect('/var/run/docker.sock')


class Docker:
    def request(self, method, path, body=None):
        connection = UnixConnection('localhost', timeout=180)
        try:
            data = None if body is None else json.dumps(body).encode()
            connection.request(method, path, data, {'Content-Type': 'application/json'})
            response = connection.getresponse()
            payload = response.read()
            require(response.status < 300, f'Local Docker operation failed (HTTP {response.status}); inspect private daemon logs')
            return json.loads(payload) if payload else None
        finally:
            connection.close()

    def inspect(self, identifier=NAME):
        require(identifier == NAME or CID.fullmatch(identifier), 'Invalid container identity')
        return self.request('GET', f'/containers/{identifier}/json')

    def image(self, identifier):
        require(IMAGE.fullmatch(identifier), 'Only immutable local image IDs are accepted')
        return self.request('GET', f'/images/{identifier}/json')

    def action(self, identifier, action):
        require(CID.fullmatch(identifier), 'Mutation requires an exact container ID')
        require(action in ('start', 'stop?t=60'), 'Unsupported operation')
        self.request('POST', f'/containers/{identifier}/{action}')

    def rename(self, identifier, name):
        require(CID.fullmatch(identifier), 'Rename requires exact ID')
        require(name == NAME or re.fullmatch(r'projectbrain-(retained|failed)-[0-9a-f]{12}', name), 'Invalid owned name')
        self.request('POST', f'/containers/{identifier}/rename?name={name}')

    def restart_policy(self, identifier, policy):
        require(CID.fullmatch(identifier), 'Update requires exact ID')
        self.request('POST', f'/containers/{identifier}/update', {'RestartPolicy': policy})

    def create(self, name, config):
        require(name == NAME or re.fullmatch(r'projectbrain-drill-[0-9a-f]{12}-(seed|new|old)', name), 'Invalid owned name')
        return self.request('POST', f'/containers/create?name={name}', config)['Id']

    def execute(self, identifier, command, stdin=None, stdout=subprocess.PIPE):
        require(CID.fullmatch(identifier), 'Exec requires exact ID')
        result = subprocess.run(['/usr/bin/docker', '--host', 'unix:///var/run/docker.sock', 'exec', '-i', identifier, *command],
                                stdin=stdin, stdout=stdout, stderr=subprocess.PIPE, timeout=600,
                                env={'PATH': '/usr/bin:/bin:/usr/sbin:/sbin'})
        require(result.returncode == 0, 'Container command failed; output withheld to protect application data')
        return result.stdout


def topology(snapshot):
    require(snapshot.get('Name') == '/projectbrain', 'Unexpected production container')
    require(CID.fullmatch(snapshot.get('Id', '')), 'Missing exact container ID')
    require(IMAGE.fullmatch(snapshot.get('Image', '')), 'Missing immutable image')
    config, host = snapshot['Config'], snapshot['HostConfig']
    env = dict(item.split('=', 1) for item in config.get('Env', []))
    require(env.get('PROJECTBRAIN_USE_EXTERNAL_DATABASE', 'false') == 'false', 'External database requires a separately reviewed adapter')
    require(env.get('PROJECTBRAIN_DATA_DIR', DATA) == DATA, 'Unexpected data directory')
    require(env.get('PROJECTBRAIN_POSTGRES_DATA_DIR', DATA + '/postgres') == DATA + '/postgres', 'Unexpected PostgreSQL directory')
    mounts = snapshot.get('Mounts', [])
    require(len(mounts) == 1, 'Expected exactly one ProjectBrain data mount')
    mount = mounts[0]
    require(mount.get('Type') == 'bind' and mount.get('Destination') == DATA and mount.get('RW') is True, 'Unsupported data mount')
    require(mount.get('Source') in ('/mnt/pool/appdata/projectbrain', '/mnt/cache/appdata/projectbrain'), 'Data mount is not the ProjectBrain-owned path')
    require(not host.get('Privileged') and not host.get('CapAdd') and not host.get('Devices') and not host.get('DeviceRequests') and not host.get('VolumesFrom'), 'Elevated or inherited runtime is not supported')
    require(host.get('PidMode', '') == '' and host.get('IpcMode', 'private') in ('', 'private'), 'Shared process namespace is not supported')
    require(host.get('NetworkMode') not in ('host', 'none') and not host.get('NetworkMode', '').startswith('container:'), 'Unsupported production network')
    networks = snapshot['NetworkSettings']['Networks']
    require(len(networks) == 1, 'Expected one production network')
    endpoint = next(iter(networks.values()))
    require(not endpoint.get('IPAMConfig') and not endpoint.get('Links'), 'Static addresses/links require a reviewed adapter')
    bindings = host.get('PortBindings', {})
    require(set(bindings) == {'80/tcp'} and len(bindings['80/tcp']) == 1 and bindings['80/tcp'][0].get('HostPort') == '1209', 'Unexpected production ingress')
    for key in ('POSTGRES_DB', 'POSTGRES_USER'):
        require(re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]{0,62}', env.get(key, 'projectbrain')), 'Invalid database identifier')
    require(config.get('Entrypoint') in (None, [], ['docker-entrypoint.sh']) and config.get('Cmd') == ['sh', '/usr/local/bin/projectbrain-unraid-entrypoint.sh'], 'Unsupported entrypoint')
    return {'container': snapshot['Id'], 'image': snapshot['Image'], 'config': config, 'host': host,
            'network': {name: {'Aliases': value.get('Aliases'), 'DriverOpts': value.get('DriverOpts')}
                        for name, value in networks.items()}, 'mounts': mounts}


def fingerprint(snapshot):
    return digest(topology(snapshot))


def production_config(snapshot, image, revision, policy_hash):
    topology(snapshot)
    config = copy.deepcopy(snapshot['Config'])
    config['Image'] = image
    config.setdefault('Labels', {})[REVISION] = revision
    config['Labels'][OWNER_LABEL] = policy_hash
    config['HostConfig'] = copy.deepcopy(snapshot['HostConfig'])
    endpoints = {}
    for name, value in snapshot['NetworkSettings']['Networks'].items():
        aliases = [alias for alias in (value.get('Aliases') or []) if alias not in (snapshot['Id'], snapshot['Id'][:12])]
        endpoints[name] = {'Aliases': aliases, 'DriverOpts': value.get('DriverOpts')}
    config['NetworkingConfig'] = {'EndpointsConfig': endpoints}
    return config


def drill_config(snapshot, image, data_path, seed=False):
    # Never carry production tokens, webhook URLs or executable overrides into a drill.
    env = dict(item.split('=', 1) for item in snapshot['Config'].get('Env', []))
    settings = {'POSTGRES_USER': env.get('POSTGRES_USER', 'projectbrain'),
                'POSTGRES_DB': env.get('POSTGRES_DB', 'projectbrain'),
                'POSTGRES_PASSWORD': secrets.token_hex(24),
                'PROJECTBRAIN_AUTH_SECRET': secrets.token_hex(32),
                'PROJECTBRAIN_OWNER_USERNAME': 'release-drill-' + secrets.token_hex(8),
                'PROJECTBRAIN_OWNER_PASSWORD': secrets.token_hex(32),
                'PROJECTBRAIN_SEED_ON_START': 'false', 'PROJECTBRAIN_DATA_SOURCE': 'database',
                'PROJECTBRAIN_DATA_DIR': DATA, 'PROJECTBRAIN_USE_EXTERNAL_DATABASE': 'false',
                'NODE_ENV': 'production', 'HOST': '127.0.0.1', 'PORT': '4000'}
    return {'Image': image, 'Env': [f'{key}={value}' for key, value in settings.items()],
            'Entrypoint': [], 'Cmd': ['sh', '-c', 'sleep 86400'] if seed else snapshot['Config']['Cmd'],
            'Labels': {'tech.itworx.projectbrain.release-drill': 'true'},
            'HostConfig': {'NetworkMode': 'none', 'RestartPolicy': {'Name': 'no'},
                           'Memory': 2147483648, 'NanoCpus': 2000000000, 'PidsLimit': 256,
                           'Binds': [f'{data_path}:{DATA}:rw']}}


def candidate_identity(actual, baseline, policy, recorded=None):
    """Handle uncertain create without rejecting Docker's image-default merging."""
    require(actual['Image'] == policy['image'] and actual['Config'].get('Labels', {}).get(OWNER_LABEL) == digest(policy), 'Container is not this transaction candidate')
    host = copy.deepcopy(actual['HostConfig'])
    expected_host = baseline['HostConfig']
    host['RestartPolicy'] = expected_host['RestartPolicy']
    # Docker can materialize the default OOM-killer setting as false instead
    # of null when recreating an existing container. Both keep the killer enabled.
    actual_oom = host.get('OomKillDisable')
    expected_oom = expected_host.get('OomKillDisable')
    if (actual_oom is None or actual_oom is False) and (expected_oom is None or expected_oom is False):
        if 'OomKillDisable' in expected_host:
            host['OomKillDisable'] = expected_oom
        else:
            host.pop('OomKillDisable', None)
    require(host == expected_host and actual['Mounts'] == baseline['Mounts'], 'Candidate storage/host configuration drifted')
    require(set(actual['NetworkSettings']['Networks']) == set(baseline['NetworkSettings']['Networks']), 'Candidate network changed')
    if recorded is not None:
        require(actual['Id'] == recorded['Id'] and actual['Config'] == recorded['Config'], 'Recorded candidate configuration drifted')


def candidate_configuration(actual, baseline, policy, image):
    candidate_identity(actual, baseline, policy)
    expected = production_config(baseline, policy['image'], policy['revision'], digest(policy))
    expected.pop('HostConfig')
    expected.pop('NetworkingConfig')
    # Docker merges image defaults for Env and Labels when creating a container.
    inherited = dict(item.split('=', 1) for item in image.get('Config', {}).get('Env', []))
    inherited.update(item.split('=', 1) for item in expected['Env'])
    require(dict(item.split('=', 1) for item in actual['Config']['Env']) == inherited, 'Candidate environment was not preserved')
    labels = dict(image.get('Config', {}).get('Labels') or {})
    labels.update(expected['Labels'])
    require(actual['Config']['Labels'] == labels, 'Candidate labels differ from reviewed configuration')
    for key, value in expected.items():
        if key not in ('Env', 'Labels'):
            require(actual['Config'].get(key) == value, 'Candidate execution configuration was not preserved')


def read_policy():
    policy = load(ROOT / 'release.json')
    require(set(policy) == {'attempt', 'image', 'revision', 'baseline_id', 'baseline_fingerprint', 'source_review'}, 'Unexpected policy fields')
    require(re.fullmatch(r'[0-9a-f]{12}', policy['attempt']), 'Unique reviewed attempt ID required')
    require(IMAGE.fullmatch(policy['image']) and SHA.fullmatch(policy['revision']), 'Exact release image and revision required')
    require(CID.fullmatch(policy['baseline_id']) and re.fullmatch(r'[0-9a-f]{64}', policy['baseline_fingerprint']), 'Exact baseline required')
    review = policy['source_review']
    require(set(review) == {'pr', 'merged_revision', 'evidence_sha256'}, 'Missing protected source-review evidence')
    require(isinstance(review['pr'], int) and not isinstance(review['pr'], bool) and review['pr'] > 0, 'Reviewed PR required')
    require(review['merged_revision'] == policy['revision'] and re.fullmatch(r'[0-9a-f]{64}', review['evidence_sha256']), 'Review does not bind this revision')
    require(file_hash(ROOT / 'source-review.json') == review['evidence_sha256'], 'Source-review evidence checksum mismatch')
    private_file(ROOT / 'source-review.json')
    return policy


def same_baseline(docker, policy):
    snapshot = docker.inspect()
    require(snapshot['Id'] == policy['baseline_id'] and fingerprint(snapshot) == policy['baseline_fingerprint'], 'Production baseline drifted; prepare a new reviewed packet')
    require(snapshot['State']['Running'], 'Production is not running')
    return snapshot


def readiness_ok(payload):
    data = json.loads(payload).get('data', {})
    checks = data.get('checks')
    require(data.get('service') == 'projectbrain-api' and data.get('dataSource') == 'database', 'Unexpected readiness service/data source')
    require(data.get('status') in ('ready', 'degraded'), 'Application readiness is blocked')
    database = data.get('database', {})
    require(database.get('required') is True and database.get('reachable') is True and database.get('provider') == 'postgresql', 'Database is not ready')
    require(isinstance(checks, list) and len(checks) > 0 and all(check.get('status') in ('pass', 'warn', 'skip') for check in checks), 'Readiness contains failing or missing checks')
    require(data.get('analysisWorker', {}).get('status') == 'ready', 'Analysis worker is not ready')
    # External executor freshness may legitimately remain degraded in an isolated
    # drill; record it separately instead of disguising it as a database failure.
    return {'status': data['status'], 'analysis_worker': 'ready', 'autonomy_executor': data.get('autonomyExecutor', {}).get('status')}


def healthy(docker, identifier):
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        try:
            readiness = readiness_ok(docker.execute(identifier, ['curl', '--fail', '--silent', '--max-time', '5', 'http://127.0.0.1/api/system/readiness']))
            docker.execute(identifier, ['curl', '--fail', '--silent', '--max-time', '5', 'http://127.0.0.1/'])
            require(docker.inspect(identifier)['State']['Running'], 'Runtime exited')
            return readiness
        except ValueError:
            time.sleep(3)
    raise ValueError('Runtime readiness did not pass within 180 seconds')


def headroom(docker, snapshot):
    size = int(docker.execute(snapshot['Id'], ['du', '-sk', DATA]).split()[0]) * 1024
    disk = shutil.disk_usage(ROOT)
    reserve = max(10 * 1024**3, disk.total // 10)
    require(disk.free > size * 3 + reserve, 'Insufficient free space for backup, isolated clone and safety reserve')


def prepare(docker, policy, packet):
    require(not packet.exists(), 'Packet already exists; preserve it and use a new reviewed policy')
    snapshot = same_baseline(docker, policy)
    candidate = docker.image(policy['image'])
    require(candidate['Id'] == policy['image'] and candidate.get('Config', {}).get('Labels', {}).get(REVISION) == policy['revision'], 'Candidate image does not bind the reviewed revision')
    headroom(docker, snapshot)
    packet.mkdir(mode=0o700)
    save(packet / 'baseline.json', snapshot)
    save(packet / 'policy.json', policy)
    env = dict(item.split('=', 1) for item in snapshot['Config'].get('Env', []))
    database = json.loads(docker.execute(snapshot['Id'], ['psql', '-h', '/run/postgresql', '-U', env.get('POSTGRES_USER', 'projectbrain'), '-d', env.get('POSTGRES_DB', 'projectbrain'), '-At', '-c',
        'SELECT json_build_object(\'version\', current_setting(\'server_version\'), \'finished_migrations\', COUNT(*) FILTER (WHERE finished_at IS NOT NULL), \'unfinished_migrations\', COUNT(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL)) FROM "_prisma_migrations"']))
    require(str(database['version']).startswith('16.') and database['unfinished_migrations'] == 0, 'Database version or migration state is not supported')
    dump = packet / 'database.dump'
    with open(dump, 'xb') as stream:
        os.chmod(dump, 0o600)
        docker.execute(snapshot['Id'], ['pg_dump', '-h', '/run/postgresql', '-U', env.get('POSTGRES_USER', 'projectbrain'), '-d', env.get('POSTGRES_DB', 'projectbrain'), '--format=custom'], stdout=stream)
        stream.flush()
        os.fsync(stream.fileno())
    require(dump.stat().st_size > 0, 'Empty database backup')
    same_baseline(docker, policy)
    save(packet / 'backup.json', {'sha256': file_hash(dump), 'created_at': time.time(), 'baseline_id': snapshot['Id'], 'policy_sha256': digest(policy), 'database': database})


def backup_valid(packet, policy, fresh=False):
    receipt = load(packet / 'backup.json')
    private_file(packet / 'database.dump')
    require(receipt['policy_sha256'] == digest(policy) and receipt['baseline_id'] == policy['baseline_id'], 'Backup belongs to another release')
    require(file_hash(packet / 'database.dump') == receipt['sha256'], 'Backup checksum mismatch')
    if fresh:
        require(0 <= time.time() - receipt['created_at'] <= 3600, 'Backup older than one hour; prepare a new packet')
    return receipt


def drill_authenticated_project(docker, identifier):
    script = '''
const origin = 'http://127.0.0.1';
const login = await fetch(origin + '/api/auth/login', {
  method: 'POST', headers: {'content-type': 'application/json'},
  body: JSON.stringify({username: process.env.PROJECTBRAIN_OWNER_USERNAME,
                        password: process.env.PROJECTBRAIN_OWNER_PASSWORD}),
  signal: AbortSignal.timeout(10000),
});
if (!login.ok) throw Error('Login failed');
const cookie = login.headers.getSetCookie().find(value => value.startsWith('projectbrain_session='));
if (!cookie) throw Error('Session cookie missing');
const headers = {cookie: cookie.split(';', 1)[0]};
async function get(path) {
  const response = await fetch(origin + path, {headers, signal: AbortSignal.timeout(10000)});
  if (!response.ok) throw Error('Authenticated request failed');
  return (await response.json()).data;
}
const projects = await get('/api/projects');
const project = projects.map(item => item.id).filter(Boolean).sort()[0];
if (!project) throw Error('No restored project found');
const path = '/api/projects/' + encodeURIComponent(project);
if (!await get(path + '/workspace') || !await get(path + '/review-queue?pageSize=1')) {
  throw Error('Project or review queue missing');
}
console.log(project);
'''
    project = docker.execute(identifier, ['node', '--input-type=module', '-e', script]).strip()
    require(project, 'Authenticated project check returned no project')
    return project


def drill(docker, policy, packet):
    snapshot = same_baseline(docker, policy)
    backup = backup_valid(packet, policy)
    headroom(docker, snapshot)
    work = packet / 'drill-data'
    work.mkdir(mode=0o700)  # No reuse of partially restored data.
    prefix = 'projectbrain-drill-' + digest(policy)[:12]
    ids = []
    checks = {}
    started = time.monotonic()
    try:
        # Capture application files separately; this is not a transactionally consistent
        # filesystem backup. The database is restored only from pg_dump, never a live PGDATA copy.
        with open(packet / 'files.tar', 'xb') as stream:
            os.chmod(stream.name, 0o600)
            docker.execute(snapshot['Id'], ['tar', '-C', DATA, '--exclude=./postgres', '-cf', '-', '.'], stdout=stream)
        with tarfile.open(packet / 'files.tar') as archive:
            require(hasattr(tarfile, 'data_filter'), 'Python with safe tar data filter is required')
            archive.extractall(work, filter='data')
        require(not (work / 'postgres').exists(), 'Archive contains a PostgreSQL directory')
        seed = docker.create(prefix + '-seed', drill_config(snapshot, snapshot['Image'], work, seed=True))
        ids.append(seed)
        save(packet / 'drill-containers.json', ids)
        docker.action(seed, 'start')
        bootstrap = '''set -eu
mkdir -p /run/postgresql /var/lib/projectbrain/postgres
chown -R postgres:postgres /run/postgresql /var/lib/projectbrain
su postgres -c "initdb -D /var/lib/projectbrain/postgres -U '$POSTGRES_USER' --auth-local=trust --auth-host=trust" >/dev/null
su postgres -c "pg_ctl -D /var/lib/projectbrain/postgres -o '-c listen_addresses=' -w start" >/dev/null
createdb -h /run/postgresql -U "$POSTGRES_USER" "$POSTGRES_DB"
pg_restore --exit-on-error --no-owner -h /run/postgresql -U "$POSTGRES_USER" -d "$POSTGRES_DB"
su postgres -c 'pg_ctl -D /var/lib/projectbrain/postgres -m fast -w stop' >/dev/null
'''
        with open(packet / 'database.dump', 'rb') as stream:
            docker.execute(seed, ['sh', '-c', bootstrap], stdin=stream)
        docker.action(seed, 'stop?t=60')
        # New image applies forward migrations to the restored data. Old image must
        # subsequently start successfully on that SAME data; no schema downgrade.
        runtime = drill_config(snapshot, policy['image'], work)
        checked_project = None
        for suffix, image in [('new', policy['image']), ('old', snapshot['Image'])]:
            identifier = docker.create(prefix + '-' + suffix, {**runtime, 'Image': image})
            ids.append(identifier)
            save(packet / 'drill-containers.json', ids)
            docker.action(identifier, 'start')
            readiness = healthy(docker, identifier)
            project = drill_authenticated_project(docker, identifier)
            require(checked_project is None or project == checked_project, 'Rollback did not reopen the same project')
            checked_project = project
            checks[suffix] = {'readiness': readiness, 'database': json.loads(docker.execute(identifier, ['sh', '-c', 'export DATABASE_URL="postgresql://${POSTGRES_USER}@127.0.0.1:5432/${POSTGRES_DB}?schema=public"; cd /app/backend && node scripts/verify-restored-database.mjs']))}
            docker.action(identifier, 'stop?t=60')
        same_baseline(docker, policy)
        save(packet / 'drill.json', {'policy_sha256': digest(policy), 'backup_sha256': backup['sha256'], 'created_at': time.time(),
                                  'candidate_image': policy['image'], 'previous_image': snapshot['Image'],
                                  'candidate_then_previous_on_same_data': True, 'network': 'none',
                                  'database_checks': checks, 'elapsed_seconds': round(time.monotonic() - started, 2),
                                  'authenticated_project_and_queue_api': 'PASS', 'authenticated_browser_flow': 'NOT_RUN'})
    finally:
        # Keep stopped owned containers and cloned data for incident review.
        for identifier in reversed(ids):
            if docker.inspect(identifier)['State']['Running']:
                docker.action(identifier, 'stop?t=60')


def promotion_gate(packet, policy):
    backup = backup_valid(packet, policy, fresh=True)
    proof = load(packet / 'drill.json')
    require(proof['policy_sha256'] == digest(policy) and proof['backup_sha256'] == backup['sha256'] and proof['candidate_then_previous_on_same_data'] is True, 'Matching rollback drill is required')
    baseline = load(packet / 'baseline.json')
    require(proof.get('candidate_image') == policy['image'] and proof.get('previous_image') == baseline['Image']
            and policy['image'] != baseline['Image'], 'Promotion requires proof with a distinct candidate and the exact previous image')
    writer_owner(policy, fresh=True)
    acceptance = load(packet / 'acceptance.json')
    require(acceptance.get('policy_sha256') == digest(policy) and acceptance.get('backup_sha256') == backup['sha256'], 'Acceptance evidence is stale')
    for key in ('authenticated_flow', 'schema_compatibility', 'application_files_review', 'ingress_baseline', 'resource_headroom'):
        require(acceptance.get(key) == 'PASS', f'Operator acceptance missing: {key}')
    private_file(packet / 'acceptance-evidence.txt')
    require(file_hash(packet / 'acceptance-evidence.txt') == acceptance.get('evidence_sha256'), 'Acceptance evidence checksum mismatch')


def writer_owner(policy, fresh=False):
    # Installed separately by the operator AFTER written AppOps writer transfer.
    # No CLI flag or application request can approve itself. Recovery can occur
    # after promotion approval expires, but never after ownership is revoked.
    transfer = load(ROOT / 'writer-transfer.json')
    require(transfer.get('project') == NAME and transfer.get('executor') == 'projectbrain-release-owner' and transfer.get('appops_writer_disabled') is True, 'Exclusive writer transfer is missing')
    require(transfer.get('policy_sha256') == digest(policy) and transfer.get('baseline_id') == policy['baseline_id'], 'Writer transfer is stale')
    if fresh:
        require(0 <= time.time() - transfer.get('issued_at', 0) <= 3600 and time.time() < transfer.get('expires_at', 0), 'Writer transfer expired')
    require(re.fullmatch(r'[0-9a-f]{64}', transfer.get('written_handoff_sha256', '')), 'Written lock handoff evidence required')
    private_file(ROOT / 'written-handoff.txt')
    require(file_hash(ROOT / 'written-handoff.txt') == transfer['written_handoff_sha256'], 'Written handoff checksum mismatch')


def journal(packet, policy, phase, **fields):
    state = load(packet / 'transaction.json') if (packet / 'transaction.json').exists() else {'policy_sha256': digest(policy)}
    state.update(fields, phase=phase, updated_at=time.time())
    save(packet / 'transaction.json', state)


def promote(docker, policy, packet):
    require(not (packet / 'transaction.json').exists(), 'Transaction already exists; use recover, never replay promotion')
    promotion_gate(packet, policy)
    snapshot = same_baseline(docker, policy)
    # All gates run before the first production mutation.
    journal(packet, policy, 'disable_original_restart', original_id=snapshot['Id'], original_image=snapshot['Image'])
    docker.restart_policy(snapshot['Id'], {'Name': 'no', 'MaximumRetryCount': 0})
    journal(packet, policy, 'stop_original')
    docker.action(snapshot['Id'], 'stop?t=60')
    journal(packet, policy, 'rename_original')
    docker.rename(snapshot['Id'], 'projectbrain-retained-' + digest(policy)[:12])
    journal(packet, policy, 'create_candidate')
    identifier = docker.create(NAME, production_config(snapshot, policy['image'], policy['revision'], digest(policy)))
    actual = docker.inspect(identifier)
    # Save the effective, daemon-merged configuration before any candidate start.
    save(packet / 'candidate.json', actual)
    candidate_configuration(actual, snapshot, policy, docker.image(policy['image']))
    journal(packet, policy, 'start_candidate', candidate_id=identifier)
    docker.action(identifier, 'start')
    readiness = healthy(docker, identifier)
    require(docker.inspect()['Id'] == identifier and docker.inspect()['Image'] == policy['image'], 'Unexpected live image after start')
    journal(packet, policy, 'runtime_ready', candidate_id=identifier, readiness=readiness)
    # Public ingress/authenticated checks remain separate evidence, not implied by readiness.


def recover(docker, policy, packet):
    writer_owner(policy)
    state = load(packet / 'transaction.json')
    require(state['policy_sha256'] == digest(policy), 'Recovery policy mismatch')
    original = docker.inspect(state['original_id'])
    require(original['Image'] == state['original_image'], 'Retained original image changed')
    require(state['original_id'] == policy['baseline_id'], 'Retained container is not the authorized original')
    baseline = load(packet / 'baseline.json')
    normalized = copy.deepcopy(original)
    normalized['Name'] = '/projectbrain'
    normalized['HostConfig']['RestartPolicy'] = baseline['HostConfig']['RestartPolicy']
    require(fingerprint(normalized) == policy['baseline_fingerprint'], 'Retained original configuration drifted')
    # Preserve the data target: recovery is an app-only rollback. Do not restore an
    # old dump over writes accepted after promotion. Schema compatibility was drilled.
    if original['Name'] != '/projectbrain':
        current = docker.request('GET', '/containers/json?all=true')
        occupants = [item for item in current if '/projectbrain' in item.get('Names', [])]
        require(len(occupants) <= 1, 'Ambiguous runtime name')
        if occupants:
            candidate = docker.inspect(occupants[0]['Id'])
            recorded = load(packet / 'candidate.json') if (packet / 'candidate.json').exists() else None
            candidate_identity(candidate, baseline, policy, recorded)
            journal(packet, policy, 'stop_candidate', candidate_id=candidate['Id'])
            docker.restart_policy(candidate['Id'], {'Name': 'no', 'MaximumRetryCount': 0})
            if candidate['State']['Running']:
                docker.action(candidate['Id'], 'stop?t=60')
            journal(packet, policy, 'retain_candidate')
            docker.rename(candidate['Id'], 'projectbrain-failed-' + digest(policy)[:12])
        journal(packet, policy, 'restore_original_name')
        docker.rename(original['Id'], NAME)
    journal(packet, policy, 'restart_original')
    docker.restart_policy(original['Id'], baseline['HostConfig']['RestartPolicy'])
    if not docker.inspect(original['Id'])['State']['Running']:
        docker.action(original['Id'], 'start')
    readiness = healthy(docker, original['Id'])
    journal(packet, policy, 'rolled_back', readiness=readiness)


def stop_drill(docker, policy, packet):
    """Recover a killed drill without ever touching production or deleting data."""
    prefix = 'projectbrain-drill-' + digest(policy)[:12]
    # Discover an uncertain create as well as IDs persisted before/after a crash.
    containers = docker.request('GET', '/containers/json?all=true')
    for item in containers:
        if not any('/' + prefix + '-' + suffix in item.get('Names', []) for suffix in ('seed', 'new', 'old')):
            continue
        actual = docker.inspect(item['Id'])
        require(actual['Config'].get('Labels', {}).get('tech.itworx.projectbrain.release-drill') == 'true', 'Drill ownership mismatch')
        require(actual['Image'] in (load(packet / 'baseline.json')['Image'], policy['image']), 'Unexpected drill image')
        require(actual['HostConfig']['NetworkMode'] == 'none' and actual['HostConfig']['RestartPolicy']['Name'] == 'no', 'Drill isolation drifted')
        mounts = actual['Mounts']
        require(len(mounts) == 1 and mounts[0]['Source'] == str(packet / 'drill-data') and mounts[0]['Destination'] == DATA, 'Drill storage drifted')
        if actual['State']['Running']:
            docker.action(actual['Id'], 'stop?t=60')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['probe', 'prepare', 'drill', 'stop-drill', 'promote', 'recover'])
    args = parser.parse_args()
    require(sys.platform == 'linux' and os.geteuid() == 0, 'Use the installed root-owned Linux executor')
    os.umask(0o077)
    docker = Docker()
    if args.action == 'probe':
        snapshot = docker.inspect()
        shape = topology(snapshot)
        print(json.dumps({'container_id': snapshot['Id'], 'image': snapshot['Image'], 'fingerprint': digest(shape),
                          'running': snapshot['State']['Running'], 'mounts': shape['mounts'],
                          'ports': shape['host']['PortBindings'], 'revision': shape['config'].get('Labels', {}).get(REVISION)}))
        return
    require(ROOT.is_mount(), 'ProjectBrain release storage is not mounted')
    policy = read_policy()
    # Advisory flock is process-owned and releases on crash. Every call uses the
    # same project lock; installation does not grant Docker socket/group access.
    import fcntl
    lock_path = ROOT / 'executor.lock'
    require(not lock_path.is_symlink(), 'Invalid lock path')
    with open(lock_path, 'a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        packet = ROOT / digest(policy)
        {'prepare': prepare, 'drill': drill, 'stop-drill': stop_drill, 'promote': promote, 'recover': recover}[args.action](docker, policy, packet)
    print(json.dumps({'action': args.action, 'policy_sha256': digest(policy), 'result': 'completed'}))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, subprocess.SubprocessError, KeyError) as error:
        # Never stringify a subprocess payload, Docker body, or secret-bearing snapshot.
        print(str(error) if isinstance(error, ValueError) else f'Executor stopped: {type(error).__name__}', file=sys.stderr)
        sys.exit(1)
