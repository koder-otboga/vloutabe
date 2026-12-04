package com.vloutabe.client;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import net.fabricmc.fabric.api.client.rendering.v1.level.LevelRenderContext;
import net.fabricmc.fabric.api.client.rendering.v1.level.LevelRenderEvents;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.OrderedSubmitNodeCollector;
import net.minecraft.client.renderer.rendertype.RenderTypes;
import net.minecraft.core.BlockPos;
import net.minecraft.client.multiplayer.ClientLevel;

public final class XRayRenderer {
	private XRayRenderer() {
	}

	public static void register() {
		LevelRenderEvents.AFTER_SOLID_FEATURES.register(XRayRenderer::render);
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
		OrderedSubmitNodeCollector collector = ctx.submitNodeCollector().order(0);
		for (BlockPos pos : XRayFeature.getFound()) {
			int color = XRayFeature.colorOf(pos, level);
			collector.submitCustomGeometry(ctx.poseStack(), RenderTypes.debugFilledBox(), (pose, vc) ->
					drawBox(vc, pose, pos.getX(), pos.getY(), pos.getZ(), color));
		}
	}

	private static void drawBox(VertexConsumer vc, PoseStack.Pose pose, int x, int y, int z, int argb) {
		float x0 = x;
		float y0 = y;
		float z0 = z;
		float x1 = x + 1;
		float y1 = y + 1;
		float z1 = z + 1;

		quad(vc, pose, x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, argb);
		quad(vc, pose, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, argb);
		quad(vc, pose, x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, argb);
		quad(vc, pose, x0, y1, z0, x1, y1, z0, x1, y1, z1, x0, y1, z1, argb);
		quad(vc, pose, x0, y0, z0, x0, y1, z0, x0, y1, z1, x0, y0, z1, argb);
		quad(vc, pose, x1, y0, z0, x1, y1, z0, x1, y1, z1, x1, y0, z1, argb);
	}

	private static void quad(VertexConsumer vc, PoseStack.Pose pose,
			float ax, float ay, float az, float bx, float by, float bz,
			float cx, float cy, float cz, float dx, float dy, float dz, int argb) {
		vc.addVertex(pose, ax, ay, az).setColor(argb);
		vc.addVertex(pose, bx, by, bz).setColor(argb);
		vc.addVertex(pose, cx, cy, cz).setColor(argb);
		vc.addVertex(pose, dx, dy, dz).setColor(argb);
	}
}
