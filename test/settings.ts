/** The one setting the Worker itself has: the key of its status page. */
export const ADMIN_KEY = "admin-secret-0123456789abcdef";
export const BINDINGS: Record<string, string> = { HETZNER_CATCHER_ADMIN_KEY: ADMIN_KEY };

/** The stored settings, as a finished setup leaves them. */
export const SETTINGS: Record<string, string> = {
  HETZNER_CATCHER_HCLOUD_TOKEN: "hetzner-secret",
  HETZNER_CATCHER_NOTIFY: "telegram",
  HETZNER_CATCHER_TELEGRAM_BOT_TOKEN: "bot-secret",
  HETZNER_CATCHER_TELEGRAM_CHAT_ID: "42",
  HETZNER_CATCHER_NAME: "target",
  HETZNER_CATCHER_TYPES: "cx43=16.00,cax31=21.00",
  HETZNER_CATCHER_CURRENCY: "EUR",
  HETZNER_CATCHER_LOCATIONS: "nbg1,fsn1,hel1",
  HETZNER_CATCHER_IMAGE: "ubuntu-24.04",
  HETZNER_CATCHER_SSH_KEYS: "deploy-key",
  HETZNER_CATCHER_PROJECT_MARKER: "marker",
  HETZNER_CATCHER_INTERVAL: "15",
  HETZNER_CATCHER_USER_DATA: "#cloud-config\n",
};
