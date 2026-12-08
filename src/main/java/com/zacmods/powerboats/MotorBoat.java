package com.zacmods.powerboats;

import java.util.function.Supplier;

import net.minecraft.core.component.DataComponents;
import net.minecraft.network.syncher.EntityDataAccessor;
import net.minecraft.network.syncher.EntityDataSerializers;
import net.minecraft.network.syncher.SynchedEntityData;
import net.minecraft.util.Mth;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.entity.vehicle.boat.Boat;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.gamerules.GameRules;
import net.minecraft.world.level.storage.ValueInput;
import net.minecraft.world.level.storage.ValueOutput;
import net.minecraft.world.phys.Vec3;

/** Runabout, hydroplane and water scooter: an open powerboat built on the vanilla boat. */
public class MotorBoat extends Boat implements PowerBoat {
	private static final EntityDataAccessor<Integer> DATA_FUEL = SynchedEntityData.defineId(MotorBoat.class, EntityDataSerializers.INT);

	private final BoatSpec spec;
	private final PowerBoatEngine engine;

	public MotorBoat(EntityType<? extends Boat> type, Level level, Supplier<Item> dropItem, BoatSpec spec) {
		super(type, level, dropItem);
		this.spec = spec;
		this.engine = new PowerBoatEngine(this, this);
		this.setFuel(spec.starterFuel());
	}

	@Override
	protected void defineSynchedData(SynchedEntityData.Builder builder) {
		super.defineSynchedData(builder);
		builder.define(DATA_FUEL, 0);
	}

	@Override
	public BoatSpec spec() {
		return this.spec;
	}

	@Override
	public PowerBoatEngine engine() {
		return this.engine;
	}

	@Override
	public boolean isEngineAuthority() {
		return this.isLocalInstanceAuthoritative();
	}

	@Override
	public int getFuel() {
		return this.entityData.get(DATA_FUEL);
	}

	@Override
	public void setFuel(int fuel) {
		this.entityData.set(DATA_FUEL, Math.clamp(fuel, 0, this.spec.tankSize()));
	}

	@Override
	public void tick() {
		this.engine.beforeTick();
		super.tick();
		this.engine.afterTick();
	}

	@Override
	public void setInput(boolean left, boolean right, boolean up, boolean down) {
		super.setInput(left, right, up, down);
		if (this.engine != null) {
			this.engine.setInput(left, right, up, down);
		}
	}

	/** Motorboats have no paddles: hide them and their splashing while the engine has fuel. */
	@Override
	public void setPaddleState(boolean left, boolean right) {
		if (this.engine != null && this.getFuel() > 0) {
			super.setPaddleState(false, false);
		} else {
			super.setPaddleState(left, right);
		}
	}

	@Override
	protected boolean canAddPassenger(Entity passenger) {
		if (this.spec.seats() == 1 && !(passenger instanceof Player)) {
			return false; // mobs must not steal the only seat
		}
		return this.getPassengers().size() < this.spec.seats() && !this.isUnderWater();
	}

	@Override
	public Vec3 getDismountLocationForPassenger(LivingEntity passenger) {
		return this.engine.dismountLocation(passenger, super.getDismountLocationForPassenger(passenger));
	}

	@Override
	public InteractionResult interact(Player player, InteractionHand hand, Vec3 location) {
		InteractionResult refuel = this.engine.tryRefuel(player, hand);
		return refuel != null ? refuel : super.interact(player, hand, location);
	}

	/** Same as vanilla, but the dropped item keeps the boat's fuel. */
	@Override
	public void destroy(ServerLevel level, Item dropItem) {
		this.kill(level);
		if (level.getGameRules().get(GameRules.ENTITY_DROPS)) {
			ItemStack stack = new ItemStack(dropItem);
			stack.set(DataComponents.CUSTOM_NAME, this.getCustomName());
			stack.set(PowerBoats.STORED_FUEL, new StoredFuel(this.getFuel(), this.spec.tankSize()));
			this.spawnAtLocation(level, stack);
		}
	}

	@Override
	protected void addAdditionalSaveData(ValueOutput output) {
		super.addAdditionalSaveData(output);
		output.putInt("PowerboatFuel", this.getFuel());
	}

	@Override
	protected void readAdditionalSaveData(ValueInput input) {
		super.readAdditionalSaveData(input);
		this.setFuel(input.getIntOr("PowerboatFuel", 0));
	}
}
