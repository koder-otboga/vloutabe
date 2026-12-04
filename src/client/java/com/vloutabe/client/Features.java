package com.vloutabe.client;

import net.minecraft.client.Minecraft;

public final class Features {
	private Features() {
	}

	public static void tick(Minecraft client) {
		if (!VloutabeClient.isUsable(client)) {
			return;
		}
		VloutabeConfig cfg = VloutabeConfig.get();
		if (cfg.xrayEnabled) {
			XRayFeature.tickScan(client);
		}
		CombatFeatures.tick(client);
	}
}
