package com.zacmods.powerboats;

/** Shared by every motorised boat so the engine logic can work on both boat base classes. */
public interface PowerBoat {
	BoatSpec spec();

	int getFuel();

	void setFuel(int fuel);

	PowerBoatEngine engine();

	/** True on the side that simulates the boat (the driver's client, or the server if nobody drives). */
	boolean isEngineAuthority();
}
