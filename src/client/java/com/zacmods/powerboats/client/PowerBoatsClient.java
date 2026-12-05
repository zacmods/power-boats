package com.zacmods.powerboats.client;

import com.mojang.blaze3d.platform.InputConstants;
import com.zacmods.powerboats.PowerBoat;
import com.zacmods.powerboats.PowerBoats;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keymapping.v1.KeyMappingHelper;
import net.fabricmc.fabric.api.client.rendering.v1.EntityRendererRegistry;
import net.fabricmc.fabric.api.client.rendering.v1.ModelLayerRegistry;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.model.geom.ModelLayerLocation;
import net.minecraft.client.renderer.entity.BoatRenderer;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.vehicle.boat.AbstractBoat;

public class PowerBoatsClient implements ClientModInitializer {
	/** Cruise control on/off. Defaults to R; can be changed under Options > Controls > Key Binds. */
	public static final KeyMapping CRUISE_KEY = KeyMappingHelper.registerKeyMapping(
			new KeyMapping("key.powerboats.cruise", InputConstants.Type.KEYBOARD, InputConstants.KEY_R, KeyMapping.Category.MISC));

	@Override
	public void onInitializeClient() {
		ClientTickEvents.END_CLIENT_TICK.register(client -> {
			while (CRUISE_KEY.consumeClick()) {
				if (client.player != null && client.player.getVehicle() instanceof PowerBoat boat) {
					boat.engine().toggleCruise(client.player);
				}
			}
		});

		register(PowerBoats.RUNABOUT, "runabout", BoatModels::runabout);
		register(PowerBoats.HYDROPLANE, "hydroplane", BoatModels::hydroplane);
		register(PowerBoats.JET_SKI, "jet_ski", BoatModels::jetSki);
		register(PowerBoats.CARGO_MOTORBOAT, "cargo_motorboat", BoatModels::cargoMotorboat);
	}

	/**
	 * Uses the vanilla boat renderer with a custom model. The renderer picks the texture from the
	 * layer id: powerboats:boat/NAME -> assets/powerboats/textures/entity/boat/NAME.png
	 */
	private static void register(EntityType<? extends AbstractBoat> type, String name, ModelLayerRegistry.TexturedLayerDefinitionProvider model) {
		ModelLayerLocation layer = new ModelLayerLocation(PowerBoats.id("boat/" + name), "main");
		ModelLayerRegistry.registerModelLayer(layer, model);
		EntityRendererRegistry.register(type, context -> new BoatRenderer(context, layer));
	}
}
