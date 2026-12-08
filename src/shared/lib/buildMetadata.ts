export type BuildMetadataValue = {
  label: string;
  value: string;
  envVar: string;
  provided: boolean;
};

const readEnv = (key: string) => {
  const value = import.meta.env[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
};

const metadataValue = (label: string, envVar: string, fallbackKeys: string[] = []): BuildMetadataValue => {
  const value = readEnv(envVar) ?? fallbackKeys.map((key) => readEnv(key)).find(Boolean);

  return {
    label,
    value: value ?? "not provided",
    envVar: [envVar, ...fallbackKeys].join(" / "),
    provided: Boolean(value),
  };
};

export const projectBrainBuildMetadata = {
  releaseTag: metadataValue("Release tag", "VITE_PROJECTBRAIN_RELEASE_TAG", ["VITE_RELEASE_TAG"]),
  commit: metadataValue("Commit", "VITE_PROJECTBRAIN_COMMIT", ["VITE_COMMIT_SHA", "VITE_GIT_COMMIT"]),
  branch: metadataValue("Branch", "VITE_PROJECTBRAIN_BRANCH", ["VITE_GIT_BRANCH"]),
  builtAt: metadataValue("Built at", "VITE_PROJECTBRAIN_BUILD_TIME", ["VITE_BUILD_TIME"]),
  source: metadataValue("Source", "VITE_PROJECTBRAIN_SOURCE", ["VITE_DEPLOY_SOURCE"]),
};

export const projectBrainBuildMetadataValues = Object.values(projectBrainBuildMetadata);

export const projectBrainBuildIdentityProvided = projectBrainBuildMetadataValues.some((item) => item.provided);
