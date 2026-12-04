package com.vloutabe;

import net.fabricmc.api.ModInitializer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public class Vloutabe implements ModInitializer {
	public static final String MOD_ID = "vloutabe";
	public static final Logger LOGGER = LoggerFactory.getLogger(MOD_ID);

	@Override
	public void onInitialize() {
		LOGGER.info("Vloutabe loaded (singleplayer-only utilities)");
	}
}
