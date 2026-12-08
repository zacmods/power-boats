package com.zacmods.powerboats.client;

import com.mojang.blaze3d.platform.InputConstants;
import com.zacmods.powerboats.PowerBoat;
import com.zacmods.powerboats.PowerBoats;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.event.lifecycle.v1.ClientTickEvents;
import net.fabricmc.fabric.api.client.keymapping.v1.KeyMappingHelper;
import net.minecraft.client.core.registries.BuiltInClientRegistries;
import net.minecraft.client.renderer.entity.EntityRenderers;
import net.fabricmc.fabric.api.client.rendering.v1.ModelLayerRegistry;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.model.geom.ModelLayerLocation;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.vehicle.boat.AbstractBoat;

public class PowerBoatsClient implements ClientModInitializer {
	/** Cruise control on/off. Defaults to K; can be changed under Options > Controls > Key Binds. */
	public static final KeyMapping CRUISE_KEY = KeyMappingHelper.registerKeyMapping(
			new KeyMapping("key.powerboats.cruise", InputConstants.Type.KEYBOARD, InputConstants.KEY_K, KeyMapping.Category.MISC));

	@Override
	public void onInitializeClient() {
		ClientTickEvents.END_CLIENT_TICK.register(client -> {
			while (CRUISE_KEY.consumeClick()) {
				if (client.player != null && client.player.getVehicle() instanceof PowerBoat boat) {
					boat.engine().toggleCruise(client.player);
				}
			}
		});

		register(PowerBoats.RUNABOUT, "runabout", BoatModels::runabout, BoatModels::runaboutWaterMask);
		register(PowerBoats.HYDROPLANE, "hydroplane", BoatModels::hydroplane, BoatModels::hydroplaneWaterMask);
		register(PowerBoats.JET_SKI, "jet_ski", BoatModels::jetSki, BoatModels::jetSkiWaterMask);
		register(PowerBoats.CARGO_MOTORBOAT, "cargo_motorboat", BoatModels::cargoMotorboat, BoatModels::cargoMotorboatWaterMask);
	}

	/** Registers a boat's model, its own water mask, and the renderer that draws both. */
	private static void register(EntityType<? extends AbstractBoat> type, String name,
			ModelLayerRegistry.TexturedLayerDefinitionProvider model, ModelLayerRegistry.TexturedLayerDefinitionProvider mask) {
		ModelLayerLocation modelLayer = new ModelLayerLocation(PowerBoats.id("boat/" + name), "main");
		ModelLayerLocation maskLayer = new ModelLayerLocation(PowerBoats.id("boat/" + name), "water_mask");
		ModelLayerRegistry.registerModelLayer(modelLayer, model);
		ModelLayerRegistry.registerModelLayer(maskLayer, mask);
		EntityRenderers.register(BuiltInClientRegistries.ENTITY_RENDERER, type, context -> new PowerBoatRenderer(context, modelLayer, maskLayer));
	}
}
