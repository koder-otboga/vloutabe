package com.vloutabe.client;

import com.mojang.blaze3d.platform.InputConstants;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keymapping.v1.KeyMappingHelper;

public class VloutabeClient implements ClientModInitializer {	public static boolean screenOpen = false;
	private static KeyMapping menuKey;
	private static KeyMapping xrayKey;

	@Override
	public void onInitializeClient() {
		VloutabeConfig.load();

		KeyMapping.Category category = KeyMapping.Category.register(Identifier.fromNamespaceAndPath("vloutabe", "main"));
		menuKey = KeyMappingHelper.registerKeyMapping(new KeyMapping(
				"key.vloutabe.menu",
				InputConstants.Type.KEYBOARD,
				InputConstants.KEY_V,
				category
		));
		xrayKey = KeyMappingHelper.registerKeyMapping(new KeyMapping(
				"key.vloutabe.xray",
				InputConstants.Type.KEYBOARD,
				InputConstants.KEY_X,
				category
		));

		ClientTickEvents.END_CLIENT_TICK.register(this::onEndClientTick);
		XRayRenderer.register();
	}

	private void onEndClientTick(Minecraft client) {
		while (menuKey.consumeClick()) {
			if (!screenOpen) {
				screenOpen = true;
				client.setScreenAndShow(new MenuScreen());
			}
		}
		while (xrayKey.consumeClick()) {
			VloutabeConfig cfg = VloutabeConfig.get();
			cfg.xrayEnabled = !cfg.xrayEnabled;
			VloutabeConfig.save();
			if (client.player != null) {
				client.player.sendOverlayMessage(Component.literal("X-Ray: " + (cfg.xrayEnabled ? "ON" : "OFF")));
			}
		}

		Features.tick(client);
	}

	public static boolean isUsable(Minecraft client) {
		return client.getSingleplayerServer() != null
				&& client.player != null
				&& client.level != null
				&& !screenOpen;
	}
}
