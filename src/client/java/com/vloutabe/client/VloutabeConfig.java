package com.vloutabe.client;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import net.fabricmc.loader.api.FabricLoader;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

public class VloutabeConfig {
	private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();
	private static final Path PATH = FabricLoader.getInstance().getConfigDir().resolve("vloutabe.json");

	private static VloutabeConfig instance;

	public boolean xrayEnabled = false;
	public boolean killAuraEnabled = false;
	public boolean autoClickerEnabled = false;
	public boolean bowAimbotEnabled = false;

	public double killAuraRange = 4.5;
	public int killAuraMaxTargets = 1;
	public double autoClickerCps = 0.625;
	public int xrayRange = 16;

	public List<String> xrayBlocks = List.of(
			"minecraft:diamond_ore",
			"minecraft:deepslate_diamond_ore",
			"minecraft:emerald_ore",
			"minecraft:deepslate_emerald_ore",
			"minecraft:gold_ore",
			"minecraft:deepslate_gold_ore",
			"minecraft:iron_ore",
			"minecraft:deepslate_iron_ore",
			"minecraft:copper_ore",
			"minecraft:deepslate_copper_ore",
			"minecraft:redstone_ore",
			"minecraft:deepslate_redstone_ore",
			"minecraft:lapis_ore",
			"minecraft:deepslate_lapis_ore",
			"minecraft:coal_ore",
			"minecraft:deepslate_coal_ore",
			"minecraft:ancient_debris",
			"minecraft:spawner"
	);

	public static VloutabeConfig get() {
		if (instance == null) {
			load();
		}
		return instance;
	}

	public static void load() {
		if (Files.exists(PATH)) {
			try {
				instance = GSON.fromJson(Files.readString(PATH), VloutabeConfig.class);
			} catch (Exception e) {
				instance = new VloutabeConfig();
			}
		} else {
			instance = new VloutabeConfig();
		}
		if (instance == null) {
			instance = new VloutabeConfig();
		}
		if (instance.autoClickerCps <= 0) {
			instance.autoClickerCps = 0.625;
		}
		if (instance.killAuraMaxTargets < 1) {
			instance.killAuraMaxTargets = 1;
		}
		save();
	}

	public static void save() {
		try {
			Files.createDirectories(PATH.getParent());
			Files.writeString(PATH, GSON.toJson(get()));
		} catch (IOException e) {
			// ignore
		}
	}
}
