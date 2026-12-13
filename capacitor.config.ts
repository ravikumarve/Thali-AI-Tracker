import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.thaliai.app",
  appName: "Thali AI",
  webDir: "dist",
  android: {
    allowMixedContent: false,
  },
};

export default config;
