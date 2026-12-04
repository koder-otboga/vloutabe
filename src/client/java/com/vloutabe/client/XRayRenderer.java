package com.vloutabe.client;

import net.fabricmc.fabric.api.client.rendering.v1.level.LevelRenderContext;
import net.fabricmc.fabric.api.client.rendering.v1.level.LevelRenderEvents;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.renderer.gizmos.DrawableGizmoPrimitives;
import net.minecraft.core.BlockPos;

import java.util.ArrayList;
import java.util.List;

/**
 * Draws X-Ray highlights using the vanilla gizmo pipeline.
 *
 * Important: submissions must happen during COLLECT_SUBMITS. Events that fire
 * later (e.g. AFTER_SOLID_FEATURES) run after the renderer has already collected
 * all submit nodes, so anything submitted there is silently dropped.
 *
 * Gizmo quads are given in world coordinates; the feature renderer offsets them
 * by the camera position itself. The always-on-top flag makes the highlights
 * render through terrain.
 */
public final class XRayRenderer {
	private XRayRenderer() {
	}

	public static void register() {
		LevelRenderEvents.COLLECT_SUBMITS.register(XRayRenderer::render);
	}

	private static void render(LevelRenderContext ctx) {
		VloutabeConfig cfg = VloutabeConfig.get();
		if (!cfg.xrayEnabled) {
			return;
		}
		ClientLevel level = Minecraft.getInstance().level;
		if (level == null) {
			return;
		}
		List<BlockPos> found = XRayFeature.getFound();
		if (found.isEmpty()) {
			return;
		}
		List<DrawableGizmoPrimitives.Quad> quads = new ArrayList<>(found.size() * 6);
		for (BlockPos pos : found) {
			addBoxQuads(quads, pos, XRayFeature.colorOf(pos, level));
		}
		DrawableGizmoPrimitives.Group group = new DrawableGizmoPrimitives.Group(
				false, List.of(), quads, List.of(), List.of(), List.of());
		ctx.submitNodeCollector().order(0).submitGizmoPrimitives(
				group, ctx.levelState().cameraRenderState, true);
	}

	private static void addBoxQuads(List<DrawableGizmoPrimitives.Quad> quads, BlockPos pos, int argb) {
		double x0 = pos.getX();
		double y0 = pos.getY();
		double z0 = pos.getZ();
		double x1 = x0 + 1;
		double y1 = y0 + 1;
		double z1 = z0 + 1;

		// -Z face
		quads.add(quad(x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, argb));
		// +Z face
		quads.add(quad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, argb));
		// -Y face
		quads.add(quad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, argb));
		// +Y face
		quads.add(quad(x0, y1, z0, x1, y1, z0, x1, y1, z1, x0, y1, z1, argb));
		// -X face
		quads.add(quad(x0, y0, z0, x0, y1, z0, x0, y1, z1, x0, y0, z1, argb));
		// +X face
		quads.add(quad(x1, y0, z0, x1, y1, z0, x1, y1, z1, x1, y0, z1, argb));
	}

	private static DrawableGizmoPrimitives.Quad quad(
			double ax, double ay, double az,
			double bx, double by, double bz,
			double cx, double cy, double cz,
			double dx, double dy, double dz, int argb) {
		return new DrawableGizmoPrimitives.Quad(
				new net.minecraft.world.phys.Vec3(ax, ay, az),
				new net.minecraft.world.phys.Vec3(bx, by, bz),
				new net.minecraft.world.phys.Vec3(cx, cy, cz),
				new net.minecraft.world.phys.Vec3(dx, dy, dz),
				argb);
	}
}
