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

const TWEAK_ICON_DATA_URL = [
  "data:image/png;base64,",
  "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",
  "KRdIAAAAAElFTkSuQmCC",
].join("");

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
    iconSvg: [
      "<svg width=\"20\" height=\"20\" viewBox=\"0 0 20 20\" fill=\"none\" ",
      "class=\"icon-sm inline-block align-middle\" aria-hidden=\"true\">",
      `<image width="20" height="20" href="${TWEAK_ICON_DATA_URL}"/></svg>`,
    ].join(""),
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
