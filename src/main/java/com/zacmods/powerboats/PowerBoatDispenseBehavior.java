package com.zacmods.powerboats;

import java.util.List;

import com.mojang.serialization.MapCodec;

import net.minecraft.core.Registry;
import net.minecraft.core.dispenser.BlockSource;
import net.minecraft.core.dispenser.DispenseBehavior;
import net.minecraft.core.dispenser.DispenseBehaviorIds;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.ResourceKey;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;

/**
 * Dispensers place powerboats exactly like vanilla boats (by running vanilla's boat behaviours),
 * then hand over any fuel the item carried from a broken boat.
 *
 * <p>Dispense behaviours are data-driven since 26.4: the items point at
 * {@code data/powerboats/dispense_behavior/power_boat.json}, which uses this behaviour type.
 */
public final class PowerBoatDispenseBehavior implements DispenseBehavior {
	public static final PowerBoatDispenseBehavior INSTANCE = new PowerBoatDispenseBehavior();
	public static final MapCodec<PowerBoatDispenseBehavior> CODEC = MapCodec.unit(INSTANCE);
	public static final ResourceKey<List<DispenseBehavior>> KEY =
			ResourceKey.create(Registries.DISPENSE_BEHAVIOR, PowerBoats.id("power_boat"));

	private PowerBoatDispenseBehavior() {
	}

	public static void register() {
		Registry.register(BuiltInRegistries.DISPENSE_BEHAVIOR_TYPE, PowerBoats.id("place_power_boat"), CODEC);
	}

	@Override
	public MapCodec<? extends DispenseBehavior> codec() {
		return CODEC;
	}

	@Override
	public DispenseResult execute(BlockSource source, ItemStack stack) {
		StoredFuel stored = stack.get(PowerBoats.STORED_FUEL);
		PowerBoatItem item = stack.getItem() instanceof PowerBoatItem powerBoatItem ? powerBoatItem : null;
		List<DispenseBehavior> vanilla = source.level().registryAccess()
				.lookupOrThrow(Registries.DISPENSE_BEHAVIOR).getValueOrThrow(DispenseBehaviorIds.BOAT);
		for (DispenseBehavior behavior : vanilla) {
			DispenseResult result = behavior.execute(source, stack);
			if (!(result instanceof DispenseResult.Failure)) {
				if (stored != null && item != null) {
					PowerBoatItem.giveFuelToNewBoat(source.level(), AABB.ofSize(Vec3.atCenterOf(source.pos()), 6.0, 6.0, 6.0), item.boatType(), stored.fuel());
				}
				return result;
			}
		}
		return DispenseResult.failure();
	}
}
