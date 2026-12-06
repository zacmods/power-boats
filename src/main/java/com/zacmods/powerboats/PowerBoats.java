package com.zacmods.powerboats;

import java.util.List;
import java.util.function.Function;
import java.util.function.Supplier;

import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.creativetab.v1.CreativeModeTabEvents;
import net.fabricmc.fabric.api.creativetab.v1.FabricCreativeModeTab;
import net.fabricmc.fabric.api.event.player.UseItemCallback;
import net.fabricmc.fabric.api.item.v1.ItemComponentTooltipProviderRegistry;
import net.minecraft.core.Registry;
import net.minecraft.core.component.DataComponentType;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.world.entity.vehicle.boat.AbstractBoat;
import net.minecraft.world.item.CreativeModeTab;
import net.minecraft.world.item.CreativeModeTabs;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.block.DispenserBlock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public class PowerBoats implements ModInitializer {
	public static final String MOD_ID = "powerboats";
	public static final Logger LOGGER = LoggerFactory.getLogger(MOD_ID);

	//                                                    seats  top   grip  turn   rev   tank   use   pitch stern
	public static final BoatSpec RUNABOUT_SPEC = new BoatSpec(2, 1.00, 0.30, 0.00F, 0.30, 16000, 1.0F, 1.00F, 1.3);
	public static final BoatSpec HYDROPLANE_SPEC = new BoatSpec(1, 1.45, 0.12, -0.35F, 0.20, 12000, 1.5F, 1.25F, 1.3);
	public static final BoatSpec JET_SKI_SPEC = new BoatSpec(1, 0.90, 0.55, 0.30F, 0.35, 9600, 0.8F, 1.45F, 0.85);
	public static final BoatSpec CARGO_SPEC = new BoatSpec(1, 0.65, 0.40, -0.20F, 0.40, 24000, 0.7F, 0.75F, 1.7);

	public static SoundEvent ENGINE_SOUND;
	/** Fuel kept on a powerboat item after its boat was broken. */
	public static DataComponentType<StoredFuel> STORED_FUEL;

	public static EntityType<MotorBoat> RUNABOUT;
	public static EntityType<MotorBoat> HYDROPLANE;
	public static EntityType<MotorBoat> JET_SKI;
	public static EntityType<CargoMotorBoat> CARGO_MOTORBOAT;

	public static PowerBoatItem RUNABOUT_ITEM;
	public static PowerBoatItem HYDROPLANE_ITEM;
	public static PowerBoatItem JET_SKI_ITEM;
	public static PowerBoatItem CARGO_MOTORBOAT_ITEM;

	public static Identifier id(String path) {
		return Identifier.fromNamespaceAndPath(MOD_ID, path);
	}

	@Override
	public void onInitialize() {
		Identifier engineId = id("engine");
		ENGINE_SOUND = Registry.register(BuiltInRegistries.SOUND_EVENT, engineId, SoundEvent.createVariableRangeEvent(engineId));

		STORED_FUEL = Registry.register(BuiltInRegistries.DATA_COMPONENT_TYPE, id("stored_fuel"),
				DataComponentType.<StoredFuel>builder().persistent(StoredFuel.CODEC).networkSynchronized(StoredFuel.STREAM_CODEC).build());
		ItemComponentTooltipProviderRegistry.addLast(STORED_FUEL);

		Registered<MotorBoat> runabout = registerBoat("runabout", item -> (type, level) -> new MotorBoat(type, level, item, RUNABOUT_SPEC));
		RUNABOUT = runabout.type();
		RUNABOUT_ITEM = runabout.item();

		Registered<MotorBoat> hydroplane = registerBoat("hydroplane", item -> (type, level) -> new MotorBoat(type, level, item, HYDROPLANE_SPEC));
		HYDROPLANE = hydroplane.type();
		HYDROPLANE_ITEM = hydroplane.item();

		Registered<MotorBoat> jetSki = registerBoat("jet_ski", item -> (type, level) -> new MotorBoat(type, level, item, JET_SKI_SPEC));
		JET_SKI = jetSki.type();
		JET_SKI_ITEM = jetSki.item();

		Registered<CargoMotorBoat> cargo = registerBoat("cargo_motorboat", item -> (type, level) -> new CargoMotorBoat(type, level, item, CARGO_SPEC));
		CARGO_MOTORBOAT = cargo.type();
		CARGO_MOTORBOAT_ITEM = cargo.item();

		List<Item> items = List.of(RUNABOUT_ITEM, HYDROPLANE_ITEM, JET_SKI_ITEM, CARGO_MOTORBOAT_ITEM);

		CreativeModeTab tab = FabricCreativeModeTab.builder()
				.title(Component.translatable("itemGroup.powerboats"))
				.icon(() -> new ItemStack(RUNABOUT_ITEM))
				.displayItems((parameters, output) -> items.forEach(output::accept))
				.build();
		Registry.register(BuiltInRegistries.CREATIVE_MODE_TAB, id("powerboats"), tab);
		CreativeModeTabEvents.modifyOutputEvent(CreativeModeTabs.TOOLS_AND_UTILITIES)
				.register(output -> items.forEach(output::accept));

		// While driving, right-click with fuel in hand to top up the tank without getting out.
		UseItemCallback.EVENT.register((player, level, hand) -> {
			if (player.getVehicle() instanceof PowerBoat boat && boat.engine() != null) {
				InteractionResult result = boat.engine().tryRefuel(player, hand);
				if (result != null) {
					return result;
				}
			}
			return InteractionResult.PASS;
		});

		LOGGER.info("Powerboats loaded: runabout, hydroplane, water scooter and cargo motorboat.");
	}

	private record Registered<T extends AbstractBoat>(EntityType<T> type, PowerBoatItem item) {
	}

	private static <T extends AbstractBoat> Registered<T> registerBoat(String name, Function<Supplier<Item>, EntityType.EntityFactory<T>> factory) {
		Identifier id = id(name);
		ResourceKey<EntityType<?>> typeKey = ResourceKey.create(Registries.ENTITY_TYPE, id);
		ResourceKey<Item> itemKey = ResourceKey.create(Registries.ITEM, id);

		// The entity needs to know its item (what it drops) before the item exists.
		DelayedItem dropItem = new DelayedItem();
		EntityType<T> type = Registry.register(BuiltInRegistries.ENTITY_TYPE, typeKey,
				EntityType.Builder.of(factory.apply(dropItem), MobCategory.MISC)
						.noLootTable()
						.sized(1.375F, 0.5625F)
						.eyeHeight(0.5625F)
						.clientTrackingRange(10)
						.build(typeKey));
		PowerBoatItem item = Registry.register(BuiltInRegistries.ITEM, itemKey,
				new PowerBoatItem(type, new Item.Properties().stacksTo(1).setId(itemKey)));
		dropItem.item = item;
		DispenserBlock.registerBehavior(item, item.dispenseBehavior());
		return new Registered<>(type, item);
	}

	private static final class DelayedItem implements Supplier<Item> {
		private Item item = Items.AIR;

		@Override
		public Item get() {
			return this.item;
		}
	}
}
