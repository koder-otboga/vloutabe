package com.vloutabe.client;

import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

import java.util.Locale;

public class MenuScreen extends Screen {
	private static final int WIDTH = 220;
	private static final int HEIGHT = 20;
	private static final int GAP = 4;
	private static final double[] CPS_PRESETS = {0.5, 0.625, 1.0, 2.0, 3.0, 5.0, 8.0, 10.0, 12.0, 15.0, 20.0};

	private VioletButton xrayToggle;
	private VioletButton killAuraToggle;
	private VioletButton autoClickerToggle;
	private VioletButton bowAimbotToggle;
	private VioletButton cpsLabel;
	private VioletButton targetsLabel;

	public MenuScreen() {
		super(Component.translatable("vloutabe.menu.title"));
	}

	@Override
	protected void init() {
		int y = 40;
		int x = this.width / 2 - WIDTH / 2;

		xrayToggle = addToggle("X-Ray", () -> VloutabeConfig.get().xrayEnabled, v -> VloutabeConfig.get().xrayEnabled = v, x, y);
		y += HEIGHT + GAP;
		killAuraToggle = addToggle("Kill Aura", () -> VloutabeConfig.get().killAuraEnabled, v -> VloutabeConfig.get().killAuraEnabled = v, x, y);
		y += HEIGHT + GAP;
		autoClickerToggle = addToggle("AutoClicker", () -> VloutabeConfig.get().autoClickerEnabled, v -> VloutabeConfig.get().autoClickerEnabled = v, x, y);
		y += HEIGHT + GAP;
		bowAimbotToggle = addToggle("Bow Aimbot", () -> VloutabeConfig.get().bowAimbotEnabled, v -> VloutabeConfig.get().bowAimbotEnabled = v, x, y);

		y += HEIGHT + 10;
		int smallW = 24;
		cpsLabel = new VioletButton(x + smallW + GAP, y, WIDTH - 2 * (smallW + GAP), HEIGHT, Component.empty(), () -> { });
		addRenderableWidget(cpsLabel);
		addRenderableWidget(new VioletButton(x, y, smallW, HEIGHT, Component.literal("-"), () -> shiftCps(-1)));
		addRenderableWidget(new VioletButton(x + WIDTH - smallW, y, smallW, HEIGHT, Component.literal("+"), () -> shiftCps(1)));

		y += HEIGHT + GAP;
		targetsLabel = new VioletButton(x + smallW + GAP, y, WIDTH - 2 * (smallW + GAP), HEIGHT, Component.empty(), () -> { });
		addRenderableWidget(targetsLabel);
		addRenderableWidget(new VioletButton(x, y, smallW, HEIGHT, Component.literal("-"), () -> shiftTargets(-1)));
		addRenderableWidget(new VioletButton(x + WIDTH - smallW, y, smallW, HEIGHT, Component.literal("+"), () -> shiftTargets(1)));

		y += HEIGHT + 12;
		addRenderableWidget(new VioletButton(x, y, WIDTH, HEIGHT, Component.translatable("gui.done"), this::onClose));

		refreshLabels();
	}

	private VioletButton addToggle(String name, java.util.function.BooleanSupplier getter, java.util.function.Consumer<Boolean> setter, int x, int y) {
		VioletButton button = new VioletButton(x, y, WIDTH, HEIGHT, Component.empty(), () -> {
			setter.accept(!getter.getAsBoolean());
			VloutabeConfig.save();
			refreshLabels();
		});
		addRenderableWidget(button);
		return button;
	}

	private void refreshLabels() {
		VloutabeConfig cfg = VloutabeConfig.get();
		xrayToggle.setMessage(Component.literal("X-Ray: " + on(cfg.xrayEnabled)));
		killAuraToggle.setMessage(Component.literal("Kill Aura: " + on(cfg.killAuraEnabled)));
		autoClickerToggle.setMessage(Component.literal("AutoClicker: " + on(cfg.autoClickerEnabled)));
		bowAimbotToggle.setMessage(Component.literal("Bow Aimbot: " + on(cfg.bowAimbotEnabled)));

		double delay = 1.0 / cfg.autoClickerCps;
		cpsLabel.setMessage(Component.literal(
				String.format(Locale.US, "CPS: %s  (%.2fs)", trimNumber(cfg.autoClickerCps), delay)));
		targetsLabel.setMessage(Component.literal("Kill Aura: " + cfg.killAuraMaxTargets
				+ (cfg.killAuraMaxTargets == 1 ? " target" : " targets")));
	}

	private static String on(boolean value) {
		return value ? "ON" : "OFF";
	}

	private static String trimNumber(double value) {
		return value == Math.floor(value) && !Double.isInfinite(value)
				? String.valueOf((long) value)
				: String.valueOf(value);
	}

	private void shiftCps(int direction) {
		VloutabeConfig cfg = VloutabeConfig.get();
		int index = 0;
		double bestDelta = Double.MAX_VALUE;
		for (int i = 0; i < CPS_PRESETS.length; i++) {
			double d = Math.abs(CPS_PRESETS[i] - cfg.autoClickerCps);
			if (d < bestDelta) {
				bestDelta = d;
				index = i;
			}
		}
		index = Math.max(0, Math.min(CPS_PRESETS.length - 1, index + direction));
		cfg.autoClickerCps = CPS_PRESETS[index];
		VloutabeConfig.save();
		refreshLabels();
	}

	private void shiftTargets(int direction) {
		VloutabeConfig cfg = VloutabeConfig.get();
		cfg.killAuraMaxTargets = Math.max(1, Math.min(10, cfg.killAuraMaxTargets + direction));
		VloutabeConfig.save();
		refreshLabels();
	}

	@Override
	public void extractBackground(GuiGraphicsExtractor graphics, int mouseX, int mouseY, float delta) {
		graphics.fillGradient(0, 0, this.width, this.height, 0xE60D0514, 0xE6260B3E);
	}

	@Override
	public void extractRenderState(GuiGraphicsExtractor graphics, int mouseX, int mouseY, float delta) {
		super.extractRenderState(graphics, mouseX, mouseY, delta);
		graphics.centeredText(this.font, this.title, this.width / 2, 18, 0xFFB366FF);
	}

	@Override
	public void removed() {
		super.removed();
		VloutabeClient.screenOpen = false;
	}

	@Override
	public boolean isPauseScreen() {
		return false;
	}
}
