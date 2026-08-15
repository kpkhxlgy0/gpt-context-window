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
let activeProcess = null;
let rendererLifecycle = null;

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

function settingsElement(documentApi, tag, className, text) {
  const element = documentApi.createElement(tag);
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function createSettingsField(documentApi, options) {
  const section = settingsElement(
    documentApi,
    "section",
    "mt-4 rounded-lg border border-token-border-default bg-token-background-secondary p-4",
  );
  const label = settingsElement(
    documentApi,
    "label",
    "text-sm font-medium text-token-text-primary",
    options.label,
  );
  const input = settingsElement(
    documentApi,
    "input",
    [
      "mt-3 h-9 w-full rounded-md border border-token-border-default ",
      "bg-token-background-primary px-3 text-sm text-token-text-primary",
    ].join(""),
  );
  input.id = `gpt-context-window-${options.testId}`;
  input.type = "number";
  input.dataset.testid = options.testId;
  label.htmlFor = input.id;
  const key = settingsElement(
    documentApi,
    "p",
    "mt-2 font-mono text-xs text-token-text-secondary",
    options.environmentKey,
  );
  const error = settingsElement(documentApi, "p", "mt-2 text-sm text-token-text-error");
  error.dataset.testid = `${options.testId}-error`;
  section.append(label, input, key, error);
  return { section, input, error };
}

function createSettingsPage(api, injectedDeps = {}) {
  const documentApi = injectedDeps.documentApi || globalThis.document;
  return {
    id: "gpt-context-window",
    title: "GPT Context Window",
    description: "配置 GPT 路由下的客户端上下文窗口和自动压缩阈值。",
    render(root) {
      let disposed = false;
      const removeListeners = [];
      root.innerHTML = "";
      root.append(
        settingsElement(documentApi, "h2", "text-lg font-medium text-token-text-primary", "GPT Context Window"),
        settingsElement(
          documentApi,
          "p",
          "mt-1 text-sm text-token-text-secondary",
          "设置会在完整退出并重新打开 Claude 后应用到所有 Code 和 Cowork 会话。",
        ),
      );

      const enabledRow = settingsElement(
        documentApi,
        "section",
        "mt-4 flex items-center gap-3 rounded-lg border border-token-border-default p-4",
      );
      const enabled = settingsElement(documentApi, "input", "cursor-interaction");
      enabled.type = "checkbox";
      enabled.id = "gpt-context-window-enabled";
      enabled.dataset.testid = "enabled";
      const enabledLabel = settingsElement(
        documentApi,
        "label",
        "text-sm font-medium text-token-text-primary",
        "启用 GPT 上下文配置",
      );
      enabledLabel.htmlFor = enabled.id;
      const enabledError = settingsElement(documentApi, "p", "text-sm text-token-text-error");
      enabledError.dataset.testid = "enabled-error";
      enabledRow.append(enabled, enabledLabel, enabledError);
      root.append(enabledRow);

      const fields = {
        maxContextTokens: createSettingsField(documentApi, {
          label: "最大上下文 Token",
          testId: "max-context-tokens",
          environmentKey: ENVIRONMENT_KEYS.maxContextTokens,
        }),
        autoCompactWindow: createSettingsField(documentApi, {
          label: "自动压缩窗口 Token",
          testId: "auto-compact-window",
          environmentKey: ENVIRONMENT_KEYS.autoCompactWindow,
        }),
        autoCompactPct: createSettingsField(documentApi, {
          label: "自动压缩阈值百分比",
          testId: "auto-compact-pct",
          environmentKey: ENVIRONMENT_KEYS.autoCompactPct,
        }),
      };
      for (const field of Object.values(fields)) root.append(field.section);

      const appliedStatus = settingsElement(
        documentApi,
        "p",
        "mt-4 text-sm text-token-text-secondary",
        "当前使用原始环境",
      );
      appliedStatus.dataset.testid = "applied-status";
      const restartStatus = settingsElement(
        documentApi,
        "p",
        "mt-2 text-sm text-token-text-secondary",
        "重启后生效",
      );
      restartStatus.dataset.testid = "restart-status";
      restartStatus.hidden = true;
      const message = settingsElement(
        documentApi,
        "p",
        "mt-2 text-sm text-token-text-secondary",
        "正在加载设置…",
      );
      message.dataset.testid = "message";

      const actions = settingsElement(documentApi, "div", "mt-4 flex items-center gap-3");
      const saveButton = settingsElement(
        documentApi,
        "button",
        [
          "border-token-border user-select-none no-drag cursor-interaction inline-flex h-8 items-center ",
          "rounded-lg border px-3 text-sm text-token-text-primary enabled:hover:bg-token-list-hover-background",
        ].join(""),
        "保存",
      );
      saveButton.type = "button";
      saveButton.dataset.testid = "save";
      const restoreRecommendedButton = settingsElement(
        documentApi,
        "button",
        "text-sm text-token-text-link-foreground hover:underline cursor-interaction",
        "恢复推荐值",
      );
      restoreRecommendedButton.type = "button";
      restoreRecommendedButton.dataset.testid = "restore-recommended";
      actions.append(saveButton, restoreRecommendedButton);

      const restartActions = settingsElement(documentApi, "div", "mt-3 flex items-center gap-3");
      restartActions.dataset.testid = "restart-actions";
      restartActions.hidden = true;
      const laterButton = settingsElement(
        documentApi,
        "button",
        "text-sm text-token-text-link-foreground hover:underline cursor-interaction",
        "稍后",
      );
      laterButton.type = "button";
      laterButton.dataset.testid = "later";
      const restartButton = settingsElement(
        documentApi,
        "button",
        "rounded-lg border border-token-border px-3 py-1 text-sm text-token-text-primary cursor-interaction",
        "退出并重启 Claude",
      );
      restartButton.type = "button";
      restartButton.dataset.testid = "restart";
      restartActions.append(laterButton, restartButton);
      root.append(appliedStatus, restartStatus, message, actions, restartActions);

      const listen = (element, type, listener) => {
        element.addEventListener(type, listener);
        removeListeners.push(() => element.removeEventListener(type, listener));
      };

      const setSettings = (settings) => {
        enabled.checked = settings.enabled;
        fields.maxContextTokens.input.value = String(settings.maxContextTokens);
        fields.autoCompactWindow.input.value = String(settings.autoCompactWindow);
        fields.autoCompactPct.input.value = String(settings.autoCompactPct);
      };

      const inputSettings = () => ({
        enabled: enabled.checked,
        maxContextTokens: fields.maxContextTokens.input.value,
        autoCompactWindow: fields.autoCompactWindow.input.value,
        autoCompactPct: fields.autoCompactPct.input.value,
      });

      const clearErrors = () => {
        enabledError.textContent = "";
        for (const field of Object.values(fields)) field.error.textContent = "";
      };

      const restoreRecommended = () => {
        setSettings({ ...DEFAULT_SETTINGS, enabled: enabled.checked });
        clearErrors();
        message.textContent = "已恢复推荐值，点击保存后生效";
      };

      const showErrors = (errors) => {
        clearErrors();
        enabledError.textContent = errors.enabled || "";
        fields.maxContextTokens.error.textContent = errors.maxContextTokens || "";
        fields.autoCompactWindow.error.textContent = errors.autoCompactWindow || "";
        fields.autoCompactPct.error.textContent = errors.autoCompactPct || "";
      };

      const renderStatus = (status) => {
        const applied = fromStartupEnvironmentConfig(status?.applied);
        appliedStatus.textContent = applied?.ok && applied.value.enabled
          ? [
            "本次启动已应用：",
            applied.value.maxContextTokens,
            applied.value.autoCompactWindow,
            applied.value.autoCompactPct,
          ].join(" / ")
          : "当前使用原始环境";
        restartStatus.hidden = !status?.restartRequired;
        restartActions.hidden = !status?.restartRequired;
        if (status?.error) message.textContent = `启动配置错误：${sanitizeError(status.error)}`;
      };

      const loadSettings = async () => {
        message.textContent = "正在加载设置…";
        try {
          const state = await api.ipc.invoke("get-settings");
          if (disposed) return;
          setSettings(state.settings);
          renderStatus(state.status);
          if (!state.status?.error) message.textContent = "设置已加载";
        } catch (error) {
          if (!disposed) message.textContent = `加载失败：${sanitizeError(error)}`;
        }
      };

      const saveSettings = async () => {
        const result = validateSettings(inputSettings());
        if (!result.ok) {
          showErrors(result.errors);
          return;
        }
        clearErrors();
        saveButton.disabled = true;
        try {
          const state = await api.ipc.invoke("save-settings", result.value);
          if (disposed) return;
          setSettings(state.settings);
          renderStatus(state.status);
          if (!state.status?.error) message.textContent = "设置已保存";
        } catch (error) {
          if (!disposed) message.textContent = `保存失败：${sanitizeError(error)}`;
        } finally {
          if (!disposed) saveButton.disabled = false;
        }
      };

      const relaunch = async () => {
        restartButton.disabled = true;
        try {
          await api.ipc.invoke("relaunch");
        } catch (error) {
          if (!disposed) {
            message.textContent = `重启失败：${sanitizeError(error)}。请手动退出并重新打开 Claude。`;
            restartButton.disabled = false;
          }
        }
      };

      listen(saveButton, "click", saveSettings);
      listen(restoreRecommendedButton, "click", restoreRecommended);
      listen(laterButton, "click", () => { restartActions.hidden = true; });
      listen(restartButton, "click", relaunch);
      void loadSettings();
      return () => {
        if (disposed) return;
        disposed = true;
        for (const remove of removeListeners.splice(0)) remove();
      };
    },
  };
}

function sanitizeError(error) {
  const message = error instanceof Error ? error.message : String(error || "unknown error");
  return message.slice(0, 500);
}

function startRenderer(api, injectedDeps = {}) {
  stopRenderer();
  const settingsHandle = api.settings
    ? api.settings.registerPage(createSettingsPage(api, injectedDeps))
    : null;
  const lifecycle = {
    stop() {
      settingsHandle?.unregister();
      if (rendererLifecycle === lifecycle) rendererLifecycle = null;
    },
  };
  rendererLifecycle = lifecycle;
  return lifecycle;
}

function stopRenderer() {
  rendererLifecycle?.stop();
}

function start(api) {
  activeProcess = api.process;
  if (api.process === "main") return startMain(api);
  if (api.process === "renderer") return startRenderer(api);
  return null;
}

function stop() {
  if (activeProcess === "main") stopMain();
  if (activeProcess === "renderer") stopRenderer();
  activeProcess = null;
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
    createSettingsPage,
    sanitizeError,
    startMain,
    stopMain,
    startRenderer,
    stopRenderer,
  },
};
