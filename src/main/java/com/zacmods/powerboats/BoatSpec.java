package com.zacmods.powerboats;

/**
 * Handling and engine numbers for one kind of powerboat.
 *
 * @param seats         how many riders fit (the first one drives)
 * @param topSpeed      top speed on open water, in blocks per tick (a vanilla boat is about 0.4)
 * @param lateralGrip   0..1, how much sideways drift is removed each tick (higher = grippier)
 * @param turnFactor    extra turning on top of vanilla; positive = tighter, negative = wider
 * @param reverseFactor reverse thrust as a fraction of forward thrust
 * @param tankSize      fuel tank size, in furnace burn ticks (coal = 1600)
 * @param fuelUse       fuel burned per tick at full throttle
 * @param enginePitch   base pitch of the engine sound
 * @param sternOffset   distance from the boat's centre to the stern, for the wake
 */
public record BoatSpec(int seats, double topSpeed, double lateralGrip, float turnFactor, double reverseFactor,
                       int tankSize, float fuelUse, float enginePitch, double sternOffset) {

	/**
	 * Extra thrust per tick needed to reach {@link #topSpeed()}. On water a vanilla boat keeps
	 * 90% of its speed each tick and adds 0.04 when rowing, so the steady speed is
	 * (0.9 * thrust + 0.04) / 0.1.
	 */
	public double thrust() {
		return Math.max(0.0, (0.1 * this.topSpeed - 0.04) / 0.9);
	}

	/** New boats come with a quarter tank so the first ride works straight away. */
	public int starterFuel() {
		return this.tankSize / 4;
	}
}
