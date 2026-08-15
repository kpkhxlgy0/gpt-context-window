const DEFAULT_SETTINGS = Object.freeze({
  enabled: false,
  maxContextTokens: 272000,
  autoCompactWindow: 250000,
  autoCompactPct: 85,
});

const ENVIRONMENT_KEYS = Object.freeze({
  maxContextTokens: "CLAUDE_CODE_MAX_CONTEXT_TOKENS",
  autoCompactWindow: "CLAUDE_CODE_AUTO_COMPACT_WINDOW",
  autoCompactPct: "CLAUDE_AUTOCOMPACT_PCT_OVERRIDE",
});

let activeMainApi = null;

function parseBase10Integer(input) {
  if (typeof input === "number") return Number.isSafeInteger(input) ? input : Number.NaN;
  if (typeof input !== "string" || !/^[0-9]+$/.test(input.trim())) return Number.NaN;
  const value = Number(input.trim());
  return Number.isSafeInteger(value) ? value : Number.NaN;
}

function validateSettings(input) {
  const value = {
    enabled: input?.enabled,
    maxContextTokens: parseBase10Integer(input?.maxContextTokens),
    autoCompactWindow: parseBase10Integer(input?.autoCompactWindow),
    autoCompactPct: parseBase10Integer(input?.autoCompactPct),
  };
  const errors = {};
  if (typeof value.enabled !== "boolean") {
    errors.enabled = "启用状态必须是布尔值。";
  }
  const maxContextTokensValid = Number.isInteger(value.maxContextTokens) && value.maxContextTokens > 100000;
  if (!maxContextTokensValid) {
    errors.maxContextTokens = "最大上下文 Token 必须是大于 100000 的整数。";
  }
  if (!Number.isInteger(value.autoCompactWindow) || value.autoCompactWindow < 100000) {
    errors.autoCompactWindow = "自动压缩窗口 Token 必须是不小于 100000 的整数。";
  } else if (
    maxContextTokensValid &&
    value.autoCompactWindow >= value.maxContextTokens
  ) {
    errors.autoCompactWindow = "自动压缩窗口 Token 必须小于最大上下文 Token。";
  }
  if (!Number.isInteger(value.autoCompactPct) || value.autoCompactPct < 1 || value.autoCompactPct > 100) {
    errors.autoCompactPct = "自动压缩阈值百分比必须是 1 到 100 的整数。";
  }
  return Object.keys(errors).length === 0
    ? { ok: true, value, errors }
    : { ok: false, errors };
}

function toStartupEnvironmentConfig(settings) {
  return {
    enabled: settings.enabled,
    variables: {
      [ENVIRONMENT_KEYS.maxContextTokens]: String(settings.maxContextTokens),
      [ENVIRONMENT_KEYS.autoCompactWindow]: String(settings.autoCompactWindow),
      [ENVIRONMENT_KEYS.autoCompactPct]: String(settings.autoCompactPct),
    },
  };
}

function fromStartupEnvironmentConfig(config) {
  if (!config) return null;
  return validateSettings({
    enabled: config.enabled,
    maxContextTokens: config.variables?.[ENVIRONMENT_KEYS.maxContextTokens],
    autoCompactWindow: config.variables?.[ENVIRONMENT_KEYS.autoCompactWindow],
    autoCompactPct: config.variables?.[ENVIRONMENT_KEYS.autoCompactPct],
  });
}

function requireActiveMainApi() {
  if (!activeMainApi) throw new Error("GPT Context Window Main lifecycle is inactive.");
  return activeMainApi;
}

function requireStartupEnvironment(api) {
  if (!api.startupEnvironment) {
    throw new Error("GPT Context Window requires Claude++ 0.2.4 or newer.");
  }
  return api.startupEnvironment;
}

function startMain(api) {
  if (!api.ipc || typeof api.ipc.handle !== "function") {
    throw new Error("GPT Context Window Main IPC is unavailable.");
  }
  activeMainApi = api;
  api.ipc.handle("get-settings", () => {
    const startupEnvironment = requireStartupEnvironment(requireActiveMainApi());
    const status = startupEnvironment.getStatus();
    const parsed = fromStartupEnvironmentConfig(status.saved);
    return {
      settings: parsed?.ok ? parsed.value : DEFAULT_SETTINGS,
      status,
    };
  });
  api.ipc.handle("save-settings", (input) => {
    const result = validateSettings(input);
    if (!result.ok) {
      const error = new Error("GPT Context Window settings are invalid.");
      error.details = result.errors;
      throw error;
    }
    const status = requireStartupEnvironment(requireActiveMainApi()).save(
      toStartupEnvironmentConfig(result.value),
    );
    return { settings: result.value, status };
  });
  api.ipc.handle("relaunch", () => requireStartupEnvironment(requireActiveMainApi()).relaunch());
}

function stopMain() {
  activeMainApi = null;
}

function start(api) {
  return api.process === "main" ? startMain(api) : null;
}

function stop() {
  stopMain();
}

module.exports = {
  start,
  stop,
  __test: {
    DEFAULT_SETTINGS,
    ENVIRONMENT_KEYS,
    parseBase10Integer,
    validateSettings,
    toStartupEnvironmentConfig,
    fromStartupEnvironmentConfig,
    startMain,
    stopMain,
  },
};
