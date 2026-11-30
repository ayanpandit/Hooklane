import { ConnectionProvider } from "@prisma/client";
import { BAILEYS_CAPABILITIES, baileysAdapter } from "./baileys.adapter.js";
import { META_CLOUD_CAPABILITIES, metaCloudAdapter } from "./metaCloud.adapter.js";
import { ProviderCapabilities } from "./types.js";

export function getProviderCapabilities(provider: ConnectionProvider): ProviderCapabilities {
  return provider === "META_CLOUD"
    ? metaCloudAdapter.getCapabilities()
    : baileysAdapter.getCapabilities();
}

export function listAllProviderCapabilities(): ProviderCapabilities[] {
  return [BAILEYS_CAPABILITIES, META_CLOUD_CAPABILITIES];
}
