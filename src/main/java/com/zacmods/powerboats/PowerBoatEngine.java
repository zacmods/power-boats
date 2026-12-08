package com.zacmods.powerboats;

import net.minecraft.ChatFormatting;
import net.minecraft.core.BlockPos;
import net.minecraft.core.component.DataComponents;
import net.minecraft.core.particles.ParticleTypes;
import net.minecraft.network.chat.Component;
import net.minecraft.network.chat.MutableComponent;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.sounds.SoundSource;
import net.minecraft.tags.FluidTags;
import net.minecraft.tags.ItemTags;
import net.minecraft.util.Mth;
import net.minecraft.util.RandomSource;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.entity.vehicle.boat.AbstractBoat;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.AABB;
import net.minecraft.world.phys.Vec3;

/**
 * Engine, fuel, handling and effects for a powerboat. The vanilla boat physics still run
 * (buoyancy, friction, collisions); this adds engine thrust on top of them, adjusts drift and
 * turning per boat, burns fuel, runs cruise control and plays the engine sound, wake and fuel gauge.
 */
public final class PowerBoatEngine {
	private static final float DEG_TO_RAD = (float) (Math.PI / 180.0);
	/** Cruise speed changes in steps of 1 block per second (0.05 blocks per tick). */
	private static final double CRUISE_STEP = 0.05;
	/** Lowest speed cruise control will hold: 5 blocks per second. */
	private static final double CRUISE_MIN = 0.25;
	/** Vanilla adds 0.04 per tick when rowing; full throttle is that plus the engine. */
	private static final double ROWING_THRUST = 0.04 / 0.9;

	private final AbstractBoat boat;
	private final PowerBoat power;

	private boolean inputLeft;
	private boolean inputRight;
	private boolean inputUp;
	private boolean inputDown;

	private float turnMemory;
	private float soundTimer;
	private float burnTimer;
	private int hudTimer;
	private double lastX = Double.NaN;
	private double lastZ;
	private double speed;

	// Cruise control. Only the driver's client simulates the boat, so this lives there.
	private boolean cruising;
	private double cruiseTarget;
	private boolean lastUp;
	private boolean lastDown;
	private int holdTicks;

	public PowerBoatEngine(AbstractBoat boat, PowerBoat power) {
		this.boat = boat;
		this.power = power;
	}

	/** Called from the boat's setInput, which the driving player's client calls every tick. */
	public void setInput(boolean left, boolean right, boolean up, boolean down) {
		this.inputLeft = left;
		this.inputRight = right;
		this.inputUp = up;
		this.inputDown = down;
	}

	/**
	 * Cruise control key: switches cruise on at the current speed (at least 5 blocks/s), or off.
	 * Called on the driver's client.
	 */
	public void toggleCruise(Player driver) {
		if (this.boat.getControllingPassenger() != driver) {
			return;
		}
		if (this.cruising) {
			this.cruising = false;
		} else if (this.power.getFuel() > 0) {
			double current = Math.max(this.forwardSpeed(), CRUISE_MIN);
			double rounded = Math.round(current / CRUISE_STEP) * CRUISE_STEP;
			this.cruiseTarget = Math.min(rounded, this.power.spec().topSpeed());
			this.cruising = true;
		}
		this.hudTimer = 5; // refresh the gauge right away
	}

	public boolean isCruising() {
		return this.cruising;
	}

	/** Engine thrust and handling. Runs before the vanilla boat physics each tick. */
	public void beforeTick() {
		if (!this.power.isEngineAuthority() || !(this.boat.getControllingPassenger() instanceof Player)) {
			this.turnMemory = 0.0F;
			this.cruising = false;
			return;
		}
		if (this.power.getFuel() <= 0) {
			this.cruising = false;
		}
		if (this.cruising) {
			this.adjustCruiseTarget();
		}
		this.lastUp = this.inputUp;
		this.lastDown = this.inputDown;
		if (this.power.getFuel() <= 0 || !this.isOnWater()) {
			this.turnMemory *= 0.9F;
			return;
		}

		BoatSpec spec = this.power.spec();
		float yaw = this.boat.getYRot() * DEG_TO_RAD;
		double fx = -Mth.sin(yaw);
		double fz = Mth.cos(yaw);

		// Split the velocity into "along the hull" and "sideways", trim the sideways drift
		// (how much depends on the hull) and add engine thrust along the hull.
		Vec3 v = this.boat.getDeltaMovement();
		double forward = v.x * fx + v.z * fz;
		double sideX = (v.x - forward * fx) * (1.0 - spec.lateralGrip());
		double sideZ = (v.z - forward * fz) * (1.0 - spec.lateralGrip());

		if (this.cruising) {
			// Hold the set speed: enough thrust to cancel water drag at that speed, plus a
			// correction towards it, never more than full throttle.
			double hold = this.cruiseTarget * (1.0 / 0.9 - 1.0);
			double push = hold + 0.5 * (this.cruiseTarget - forward);
			forward += Math.clamp(push, 0.0, spec.thrust() + ROWING_THRUST);
		} else if (this.inputUp && !this.inputDown) {
			forward += spec.thrust();
		} else if (this.inputDown && !this.inputUp) {
			forward -= spec.thrust() * spec.reverseFactor();
		}
		this.boat.setDeltaMovement(forward * fx + sideX, v.y, forward * fz + sideZ);

		// Vanilla turning builds up and decays the same way; scale it per boat.
		this.turnMemory *= 0.9F;
		if (this.inputLeft) {
			this.turnMemory -= 1.0F;
		}
		if (this.inputRight) {
			this.turnMemory += 1.0F;
		}
		float extraYaw = this.turnMemory * spec.turnFactor();
		if (Math.abs(extraYaw) > 0.001F) {
			this.boat.setYRot(this.boat.getYRot() + extraYaw);
			for (Entity passenger : this.boat.getPassengers()) {
				passenger.setYRot(passenger.getYRot() + extraYaw);
				passenger.setYHeadRot(passenger.getYHeadRot() + extraYaw);
			}
		}
	}

	/**
	 * While cruising, W and S nudge the set speed by 1 block/s per tap, or keep changing it
	 * while held. Bringing it down to zero switches cruise off.
	 */
	private void adjustCruiseTarget() {
		boolean up = this.inputUp && !this.inputDown;
		boolean down = this.inputDown && !this.inputUp;
		if (!up && !down) {
			this.holdTicks = 0;
			return;
		}
		boolean pressed = up ? !this.lastUp : !this.lastDown;
		this.holdTicks = pressed ? 0 : this.holdTicks + 1;
		if (pressed || (this.holdTicks >= 8 && this.holdTicks % 3 == 0)) {
			double step = up ? CRUISE_STEP : -CRUISE_STEP;
			this.cruiseTarget = Math.min(this.cruiseTarget + step, this.power.spec().topSpeed());
			this.hudTimer = 5;
			if (this.cruiseTarget < CRUISE_STEP / 2) {
				this.cruising = false;
			}
		}
	}

	private double forwardSpeed() {
		float yaw = this.boat.getYRot() * DEG_TO_RAD;
		Vec3 v = this.boat.getDeltaMovement();
		return v.x * -Mth.sin(yaw) + v.z * Mth.cos(yaw);
	}

	/** Fuel use (server) and sound, wake and gauge (client). Runs after the vanilla tick. */
	public void afterTick() {
		double x = this.boat.getX();
		double z = this.boat.getZ();
		if (Double.isNaN(this.lastX)) {
			this.speed = 0.0;
		} else {
			double dx = x - this.lastX;
			double dz = z - this.lastZ;
			double moved = Math.sqrt(dx * dx + dz * dz);
			this.speed = moved > 4.0 ? 0.0 : moved; // ignore teleports
		}
		this.lastX = x;
		this.lastZ = z;

		BoatSpec spec = this.power.spec();
		float ratio = (float) Math.clamp(this.speed / spec.topSpeed(), 0.0, 1.0);
		boolean driven = this.boat.getControllingPassenger() instanceof Player;
		Level level = this.boat.level();

		if (!level.isClientSide()) {
			if (driven) {
				this.burnFuel(spec, ratio);
			}
		} else {
			this.clientEffects(level, spec, ratio, driven);
		}
	}

	private void burnFuel(BoatSpec spec, float ratio) {
		int fuel = this.power.getFuel();
		if (fuel <= 0 || this.speed < 0.03) {
			return;
		}
		this.burnTimer += (0.25F + 0.75F * ratio) * spec.fuelUse();
		int whole = (int) this.burnTimer;
		if (whole > 0) {
			this.burnTimer -= whole;
			this.power.setFuel(fuel - whole);
		}
	}

	private void clientEffects(Level level, BoatSpec spec, float ratio, boolean driven) {
		boolean running = driven && this.power.getFuel() > 0;

		// Engine: short overlapping clips, faster and higher-pitched with speed.
		if (running) {
			this.soundTimer += 0.2F + 0.3F * ratio;
			if (this.soundTimer >= 1.0F) {
				this.soundTimer -= 1.0F;
				level.playLocalSound(this.boat.getX(), this.boat.getY() + 0.4, this.boat.getZ(), PowerBoats.ENGINE_SOUND,
						SoundSource.NEUTRAL, 0.3F + 0.35F * ratio, spec.enginePitch() * (0.8F + 0.7F * ratio), false);
			}
		} else {
			this.soundTimer = 0.0F;
		}

		// Wake behind the stern, and spray off the bow at speed.
		if (running && ratio > 0.2F && this.isOnWater()) {
			RandomSource random = level.getRandom();
			float yaw = this.boat.getYRot() * DEG_TO_RAD;
			double fx = -Mth.sin(yaw);
			double fz = Mth.cos(yaw);
			double sternX = this.boat.getX() - fx * spec.sternOffset();
			double sternZ = this.boat.getZ() - fz * spec.sternOffset();
			int count = 1 + (int) (ratio * 3.0F);
			for (int i = 0; i < count; i++) {
				level.addParticle(ParticleTypes.SPLASH,
						sternX + (random.nextDouble() - 0.5) * 0.8, this.boat.getY() + 0.3, sternZ + (random.nextDouble() - 0.5) * 0.8,
						0.0, 0.05 + 0.1 * ratio, 0.0);
			}
			if (ratio > 0.5F) {
				double px = -fz;
				double pz = fx;
				for (int side = -1; side <= 1; side += 2) {
					level.addParticle(ParticleTypes.SPLASH,
							this.boat.getX() + fx * 0.7 + px * side * 0.7, this.boat.getY() + 0.35, this.boat.getZ() + fz * 0.7 + pz * side * 0.7,
							px * side * 0.15, 0.12, pz * side * 0.15);
				}
			}
		}

		// Fuel gauge and speedometer on the action bar for the driver.
		if (this.boat.getControllingPassenger() instanceof Player player && player.isLocalPlayer()) {
			if (++this.hudTimer >= 5) {
				this.hudTimer = 0;
				player.sendOverlayMessage(this.gauge(spec));
			}
		}
	}

	private Component gauge(BoatSpec spec) {
		int fuel = this.power.getFuel();
		if (fuel <= 0) {
			return Component.translatable("hud.powerboats.out_of_fuel").withStyle(ChatFormatting.RED);
		}
		int bars = Math.clamp(Mth.ceil(10.0 * fuel / spec.tankSize()), 1, 10);
		ChatFormatting color = bars <= 2 ? ChatFormatting.RED : bars <= 5 ? ChatFormatting.YELLOW : ChatFormatting.GREEN;
		MutableComponent text = Component.translatable("hud.powerboats.fuel").withStyle(ChatFormatting.GRAY);
		text.append(Component.literal(" "));
		text.append(Component.literal("■".repeat(bars)).withStyle(color));
		text.append(Component.literal("■".repeat(10 - bars)).withStyle(ChatFormatting.DARK_GRAY));
		// One block is one metre, so blocks per second are also metres per second.
		long blocksPerSecond = Math.round(this.speed * 20.0);
		text.append(Component.literal("   ").append(Component.translatable("hud.powerboats.speed", blocksPerSecond)).withStyle(ChatFormatting.WHITE));
		if (this.cruising) {
			long target = Math.round(this.cruiseTarget * 20.0);
			text.append(Component.literal("   ").append(Component.translatable("hud.powerboats.cruise", target)).withStyle(ChatFormatting.AQUA));
		}
		return text;
	}

	/**
	 * Right-click with anything that burns in a furnace to refuel.
	 *
	 * @return the result, or null if this was not a refuel attempt
	 */
	public InteractionResult tryRefuel(Player player, InteractionHand hand) {
		if (player.isSecondaryUseActive()) {
			return null;
		}
		ItemStack stack = player.getItemInHand(hand);
		if (stack.isEmpty()) {
			return null;
		}
		Level level = this.boat.level();
		int burn = fuelValue(stack);
		if (burn <= 0) {
			return null;
		}

		BoatSpec spec = this.power.spec();
		if (this.power.getFuel() >= spec.tankSize()) {
			if (!level.isClientSide()) {
				player.sendOverlayMessage(Component.translatable("message.powerboats.tank_full").withStyle(ChatFormatting.YELLOW));
			}
			return InteractionResult.SUCCESS;
		}

		if (!level.isClientSide()) {
			boolean lava = stack.is(Items.LAVA_BUCKET);
			this.power.setFuel(this.power.getFuel() + burn);
			if (!player.getAbilities().instabuild) {
				stack.shrink(1);
				if (lava) {
					// Lava buckets don't stack, so the hand is always free for the empty bucket.
					player.setItemInHand(hand, new ItemStack(Items.BUCKET));
				}
			}
			this.boat.playSound(lava ? SoundEvents.BUCKET_EMPTY_LAVA : SoundEvents.FURNACE_FIRE_CRACKLE, 1.0F, 1.0F);
			int percent = Math.round(100.0F * this.power.getFuel() / spec.tankSize());
			player.sendOverlayMessage(Component.translatable("message.powerboats.refueled", percent).withStyle(ChatFormatting.GREEN));
		}
		return InteractionResult.SUCCESS;
	}

	/**
	 * How much fuel an item adds, in furnace burn ticks. Matches the vanilla furnace for the common
	 * fuels; anything else a furnace accepts (it has the cooking fuel component) counts as a little.
	 */
	private static int fuelValue(ItemStack stack) {
		if (stack.is(Items.LAVA_BUCKET)) {
			return 20000;
		}
		if (stack.is(Items.COAL_BLOCK)) {
			return 16000;
		}
		if (stack.is(Items.DRIED_KELP_BLOCK)) {
			return 4000;
		}
		if (stack.is(Items.BLAZE_ROD)) {
			return 2400;
		}
		if (stack.is(Items.COAL) || stack.is(Items.CHARCOAL)) {
			return 1600;
		}
		if (!stack.has(DataComponents.COOKING_FUEL)) {
			return 0;
		}
		if (stack.is(ItemTags.LOGS) || stack.is(ItemTags.PLANKS)) {
			return 300;
		}
		return 200;
	}

	/**
	 * Where a rider ends up after getting out. Vanilla steps you onto land when there is some;
	 * over open water it stands you on top of the boat, which on these long hulls leaves you in the
	 * middle of the model on a bobbing box, and you then swim out through it pushing the boat. So
	 * over water, put the rider in the water clear of the hull, on the side they are facing.
	 */
	public Vec3 dismountLocation(LivingEntity passenger, Vec3 vanilla) {
		boolean onTopOfBoat = Math.abs(vanilla.x - this.boat.getX()) < 0.01 && Math.abs(vanilla.z - this.boat.getZ()) < 0.01;
		if (!onTopOfBoat) {
			return vanilla; // vanilla found land to step onto
		}

		float yaw = this.boat.getYRot() * DEG_TO_RAD;
		double fx = -Mth.sin(yaw);
		double fz = Mth.cos(yaw);
		float look = passenger.getYRot() * DEG_TO_RAD;
		double lookX = -Mth.sin(look);
		double lookZ = Mth.cos(look);

		// Side the rider faces first, then the other side, then off the stern, then off the bow.
		double sideX = -fz;
		double sideZ = fx;
		if (sideX * lookX + sideZ * lookZ < 0.0) {
			sideX = -sideX;
			sideZ = -sideZ;
		}
		double sideDistance = this.boat.getBbWidth() / 2.0 + passenger.getBbWidth() / 2.0 + 0.4;
		double endDistance = this.power.spec().sternOffset() + passenger.getBbWidth() / 2.0 + 0.4;
		double[][] candidates = {
				{sideX * sideDistance, sideZ * sideDistance},
				{-sideX * sideDistance, -sideZ * sideDistance},
				{-fx * endDistance, -fz * endDistance},
				{fx * endDistance, fz * endDistance},
		};

		Level level = this.boat.level();
		for (double[] offset : candidates) {
			Vec3 target = new Vec3(this.boat.getX() + offset[0], this.boat.getY(), this.boat.getZ() + offset[1]);
			AABB box = passenger.getType().getDimensions().makeBoundingBox(target);
			if (level.noCollision(passenger, box)) {
				return target;
			}
		}
		return vanilla;
	}

	public boolean isOnWater() {
		Level level = this.boat.level();
		BlockPos pos = BlockPos.containing(this.boat.getX(), this.boat.getY() + 0.2, this.boat.getZ());
		return level.getFluidState(pos).is(FluidTags.WATER) || level.getFluidState(pos.below()).is(FluidTags.WATER);
	}
}
