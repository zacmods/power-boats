package com.zacmods.powerboats;

import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.entity.vehicle.boat.AbstractBoat;
import net.minecraft.world.item.BoatItem;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;

/**
 * A powerboat item. Placing it works exactly like a vanilla boat; afterwards, if the item
 * carried fuel from a broken boat, that fuel goes into the boat that was just placed.
 */
public class PowerBoatItem extends BoatItem {
	private final EntityType<? extends AbstractBoat> boatType;

	public PowerBoatItem(EntityType<? extends AbstractBoat> boatType, Properties properties) {
		// Since 26.4 the item's entity_data component picks the boat, and dispensing is data-driven.
		super(properties.spawns(boatType).dispensed(PowerBoatDispenseBehavior.KEY));
		this.boatType = boatType;
	}

	public EntityType<? extends AbstractBoat> boatType() {
		return this.boatType;
	}

	@Override
	public InteractionResult use(Level level, Player player, InteractionHand hand) {
		StoredFuel stored = player.getItemInHand(hand).get(PowerBoats.STORED_FUEL);
		InteractionResult result = super.use(level, player, hand);
		if (stored != null && !level.isClientSide() && result.consumesAction()) {
			giveFuelToNewBoat(level, player.getBoundingBox().inflate(8.0), this.boatType, stored.fuel());
		}
		return result;
	}

	/**
	 * A boat placed this tick hasn't ticked yet (tickCount 0); that's the one that came from
	 * this item. Give it the stored fuel instead of a new boat's starter fuel.
	 */
	static void giveFuelToNewBoat(Level level, AABB area, EntityType<?> type, int fuel) {
		AbstractBoat newest = null;
		double best = Double.MAX_VALUE;
		Vec3 centre = area.getCenter();
		for (AbstractBoat boat : level.getEntitiesOfClass(AbstractBoat.class, area, b -> b.getType() == type && b.tickCount == 0)) {
			double distance = boat.position().distanceToSqr(centre);
			if (distance < best) {
				best = distance;
				newest = boat;
			}
		}
		if (newest instanceof PowerBoat powerBoat) {
			powerBoat.setFuel(fuel);
		}
	}
}
