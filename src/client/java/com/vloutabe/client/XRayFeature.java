package com.vloutabe.client;

import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.resources.Identifier;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.state.BlockState;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

public final class XRayFeature {
	private static final Map<String, Integer> BLOCK_COLORS = new HashMap<>(Map.ofEntries(
			Map.entry("diamond_ore", 0x66F2F2F2),
			Map.entry("emerald_ore", 0x6617DD62),
			Map.entry("gold_ore", 0x66FCEE4B),
			Map.entry("iron_ore", 0x66D8AF8B),
			Map.entry("copper_ore", 0x66E77C57),
			Map.entry("redstone_ore", 0x66FF0000),
			Map.entry("lapis_ore", 0x66454ADF),
			Map.entry("coal_ore", 0x66232323),
			Map.entry("ancient_debris", 0x6684544C),
			Map.entry("spawner", 0x6618618E)
	));

	private static Set<Block> targetBlocks = new HashSet<>();
	private static final List<BlockPos> found = new ArrayList<>();
	private static int scanCooldown;

	private XRayFeature() {
	}

	public static void rebuildTargets() {
		targetBlocks = new HashSet<>();
		for (String id : VloutabeConfig.get().xrayBlocks) {
			Identifier identifier = Identifier.tryParse(id.toLowerCase(Locale.ROOT));
			if (identifier != null) {
				Block block = BuiltInRegistries.BLOCK.getValue(identifier);
				targetBlocks.add(block);
			}
		}
	}

	public static void tickScan(Minecraft client) {
		if (scanCooldown-- > 0) {
			return;
		}
		scanCooldown = 10;
		rebuildTargets();
		found.clear();
		ClientLevel level = client.level;
		if (level == null || client.player == null) {
			return;
		}
		int range = Math.max(4, Math.min(48, VloutabeConfig.get().xrayRange));
		BlockPos center = client.player.blockPosition();
		for (int dx = -range; dx <= range; dx++) {
			for (int dy = -range; dy <= range; dy++) {
				for (int dz = -range; dz <= range; dz++) {
					BlockPos pos = center.offset(dx, dy, dz);
					if (pos.getY() < level.getMinY() || pos.getY() >= level.getMaxY()) {
						continue;
					}
					BlockState state = level.getBlockState(pos);
					if (targetBlocks.contains(state.getBlock())) {
						found.add(pos.immutable());
					}
				}
			}
		}
	}

	public static List<BlockPos> getFound() {
		return found;
	}

	public static int colorOf(BlockPos pos, ClientLevel level) {
		String id = BuiltInRegistries.BLOCK.getKey(level.getBlockState(pos).getBlock()).getPath();
		for (Map.Entry<String, Integer> e : BLOCK_COLORS.entrySet()) {
			if (id.endsWith(e.getKey())) {
				return e.getValue();
			}
		}
		return 0x66FFFFFF;
	}
}
