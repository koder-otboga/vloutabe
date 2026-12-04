package com.vloutabe.client;

import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.AbstractButton;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.network.chat.Component;
import net.minecraft.client.input.InputWithModifiers;

/** Dark violet themed button for the Vloutabe menu. */
public class VioletButton extends AbstractButton {
	private static final int BG_IDLE = 0xFF1C0E2E;
	private static final int BG_HOVER = 0xFF3B1A5C;
	private static final int BORDER_IDLE = 0xFF4A2470;
	private static final int BORDER_HOVER = 0xFF9B4DFF;
	private static final int TEXT_COLOR = 0xFFD9B8FF;
	private static final int TEXT_DISABLED = 0xFF6B5A80;

	private final Runnable action;

	public VioletButton(int x, int y, int width, int height, Component message, Runnable action) {
		super(x, y, width, height, message);
		this.action = action;
	}

	@Override
	public void onPress(InputWithModifiers input) {
		action.run();
	}

	@Override
	protected void updateWidgetNarration(net.minecraft.client.gui.narration.NarrationElementOutput output) {
		defaultButtonNarrationText(output);
	}

	@Override
	protected void extractContents(GuiGraphicsExtractor graphics, int mouseX, int mouseY, float delta) {
		int x = getX();
		int y = getY();
		int w = getWidth();
		int h = getHeight();

		int bg = isHoveredOrFocused() ? BG_HOVER : BG_IDLE;
		int border = isHoveredOrFocused() ? BORDER_HOVER : BORDER_IDLE;
		int textColor = active ? TEXT_COLOR : TEXT_DISABLED;

		graphics.fill(x, y, x + w, y + h, bg);
		graphics.outline(x, y, x + w, y + h, border);
		graphics.centeredText(Minecraft.getInstance().font, getMessage(), x + w / 2, y + (h - 8) / 2, textColor);
	}
}
