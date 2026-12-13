function format(message, args) {
  return message.replace(/\{(\d+)\}/g, (_, index) => String(args[Number(index)] ?? ""));
}

function pickCursor(items) {
  return items.find((item) => item.value === "cursor")
    ?? items.find((item) => item.value !== "all")
    ?? items[1];
}

function pickItem(items) {
  const values = items.map((item) => item && item.value);
  if (values.includes("same") && values.includes("workspace")) {
    const dest = process.env.SKILL_BRIDGE_SMOKE_COPY_DEST || "same";
    return items.find((item) => item.value === dest) ?? items[0];
  }
  return pickCursor(items);
}

module.exports = {
  window: {
    showQuickPick: async (items) => pickItem(items),
    showWarningMessage: async (_message, _options, action) => action,
    showInformationMessage: async (_message, _options, action) => action
  },
  l10n: {
    t: (message, ...args) => format(message, args),
    bundle: {}
  },
  env: {
    language: "en"
  },
  Uri: {
    file: (value) => ({ fsPath: value, scheme: "file" })
  }
};
