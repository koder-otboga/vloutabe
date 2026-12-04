package com.vloutabe.client;

import net.minecraft.client.Minecraft;
import net.minecraft.client.player.LocalPlayer;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.decoration.ArmorStand;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.component.SwingAnimation;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.EntityHitResult;
import net.minecraft.world.phys.Vec3;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public final class CombatFeatures {
	private static final double ARROW_SPEED = 3.0;
	private static final double ARROW_GRAVITY = 0.05;
	private static int autoClickerCounter = 0;

	private CombatFeatures() {
	}

	public static void tick(Minecraft client) {
		VloutabeConfig cfg = VloutabeConfig.get();
		if (cfg.bowAimbotEnabled) {
			bowAimbot(client);
		}
		if (cfg.killAuraEnabled) {
			killAura(client);
		}
		if (cfg.autoClickerEnabled) {
			autoClicker(client);
		}
	}

	private static List<Entity> collectTargets(Minecraft client, LocalPlayer player, double range) {
		Vec3 center = player.position();
		AABB box = new AABB(
				center.x - range, center.y - range, center.z - range,
				center.x + range, center.y + range, center.z + range
		);
		List<Entity> targets = new ArrayList<>(client.level.getEntities(player, box, e ->
				e instanceof LivingEntity le
						&& le.isAlive()
						&& !(e instanceof Player)
						&& !(e instanceof ArmorStand)
						&& !le.isSpectator()
						&& le.hurtTime <= 5));
		targets.sort(Comparator.comparingDouble(player::distanceToSqr));
		return targets;
	}

	private static void killAura(Minecraft client) {
		LocalPlayer player = client.player;
		if (client.gameMode == null || player == null) {
			return;
		}
		VloutabeConfig cfg = VloutabeConfig.get();
		double range = Math.max(1.0, Math.min(8.0, cfg.killAuraRange));
		int maxTargets = Math.max(1, cfg.killAuraMaxTargets);

		List<Entity> targets = collectTargets(client, player, range);
		if (targets.isEmpty()) {
			return;
		}
		int attacked = 0;
		for (Entity target : targets) {
			if (attacked >= maxTargets) {
				break;
			}
			player.resetAttackStrengthTicker();
			client.gameMode.attack(player, target);
			player.swing(InteractionHand.MAIN_HAND, SwingAnimation.DEFAULT, false);
			attacked++;
		}
	}

	private static void autoClicker(Minecraft client) {
		LocalPlayer player = client.player;
		if (client.gameMode == null || player == null) {
			return;
		}
		if (autoClickerCounter-- > 0) {
			return;
		}
		double cps = Math.max(0.1, Math.min(20.0, VloutabeConfig.get().autoClickerCps));
		autoClickerCounter = Math.max(1, (int) Math.round(20.0 / cps));
		if (client.hitResult instanceof EntityHitResult hit && hit.getEntity() instanceof LivingEntity le && le.isAlive()) {
			player.resetAttackStrengthTicker();
			client.gameMode.attack(player, hit.getEntity());
		}
		player.swing(InteractionHand.MAIN_HAND, SwingAnimation.DEFAULT, false);
	}

	private static void bowAimbot(Minecraft client) {
		LocalPlayer player = client.player;
		if (player == null || !player.isUsingItem()) {
			return;
		}
		if (!player.getUseItem().is(Items.BOW) && !player.getUseItem().is(Items.CROSSBOW)) {
			return;
		}
		Vec3 eye = player.getEyePosition();
		Vec3 look = player.getViewVector(1.0f);
		double bestScore = -1.0;
		LivingEntity best = null;
		double range = 64.0;
		AABB box = new AABB(
				eye.x - range, eye.y - range, eye.z - range,
				eye.x + range, eye.y + range, eye.z + range
		);
		for (Entity e : client.level.getEntities(player, box, e -> e instanceof LivingEntity le && le.isAlive() && !le.isSpectator())) {
			LivingEntity le = (LivingEntity) e;
			Vec3 toTarget = le.getEyePosition().subtract(eye);
			double dist = toTarget.length();
			if (dist < 1.0 || dist > range) {
				continue;
			}
			Vec3 flat = toTarget.normalize();
			double dot = flat.dot(look);
			if (dot < 0.9) {
				continue;
			}
			if (dot > bestScore) {
				bestScore = dot;
				best = le;
			}
		}
		if (best == null) {
			return;
		}
		Vec3 target = best.getEyePosition().subtract(eye);
		double dxz = Math.sqrt(target.x * target.x + target.z * target.z);
		double flightTime = dxz / ARROW_SPEED;
		double drop = 0.5 * ARROW_GRAVITY * flightTime * flightTime;
		double yaw = Math.toDegrees(Math.atan2(target.z, target.x)) - 90.0;
		double pitch = -Math.toDegrees(Math.atan2(target.y + drop, dxz));
		player.setYRot((float) yaw);
		player.setXRot((float) pitch);
	}
}
