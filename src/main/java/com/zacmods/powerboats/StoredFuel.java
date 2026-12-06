package com.zacmods.powerboats;

import java.util.function.Consumer;

import com.mojang.serialization.Codec;
import com.mojang.serialization.codecs.RecordCodecBuilder;
import net.minecraft.ChatFormatting;
import net.minecraft.core.component.DataComponentGetter;
import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.chat.Component;
import net.minecraft.network.codec.ByteBufCodecs;
import net.minecraft.network.codec.StreamCodec;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.TooltipFlag;
import net.minecraft.world.item.component.TooltipProvider;

/**
 * Fuel carried by a powerboat item after the boat was broken, so placing it again gives the
 * fuel back. Shown on the item's tooltip.
 *
 * @param fuel fuel left, in furnace burn ticks
 * @param tank the boat's tank size, for the percentage on the tooltip
 */
public record StoredFuel(int fuel, int tank) implements TooltipProvider {
	public static final Codec<StoredFuel> CODEC = RecordCodecBuilder.create(instance -> instance.group(
			Codec.INT.fieldOf("fuel").forGetter(StoredFuel::fuel),
			Codec.INT.fieldOf("tank").forGetter(StoredFuel::tank)
	).apply(instance, StoredFuel::new));

	public static final StreamCodec<RegistryFriendlyByteBuf, StoredFuel> STREAM_CODEC = StreamCodec.composite(
			ByteBufCodecs.VAR_INT, StoredFuel::fuel,
			ByteBufCodecs.VAR_INT, StoredFuel::tank,
			StoredFuel::new);

	public int percent() {
		return this.tank <= 0 ? 0 : Math.round(100.0F * this.fuel / this.tank);
	}

	@Override
	public void addToTooltip(Item.TooltipContext context, Consumer<Component> tooltip, TooltipFlag flag, DataComponentGetter components) {
		int percent = this.percent();
		ChatFormatting color = percent <= 20 ? ChatFormatting.RED : percent <= 50 ? ChatFormatting.YELLOW : ChatFormatting.GREEN;
		tooltip.accept(Component.translatable("tooltip.powerboats.fuel", percent).withStyle(color));
	}
}
