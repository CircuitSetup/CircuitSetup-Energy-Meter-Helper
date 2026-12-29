"""Constants for CircuitSetup Energy Meter Helper."""

DOMAIN = "circuitsetup_energy_meter_helper"
INTEGRATION_NAME = "CircuitSetup Energy Meter Helper"
PANEL_URL_PATH = "circuitsetup-energy-meter-helper"
CONF_ESPHOME_ENTRY_ID = "esphome_entry_id"
CONF_DEVICE_BUILDER_SLUG = "device_builder_slug"
CONF_INSPECTION_ADMISSION = "inspection_admission"
ESPHOME_INSTALL_URL = "https://esphome.io/install/"
ESPHOME_DEVICE_BUILDERS = {
    "5c53de3b_esphome": "ESPHome Device Builder",
    "5c53de3b_esphome-beta": "ESPHome Device Builder (beta)",
    "5c53de3b_esphome-dev": "ESPHome Device Builder (dev)",
}
DATA_PANEL_REBIND_ENTRY_ID = "_panel_rebind_entry_id"
SETUP_LATER = "setup_later"
METER_UPDATE_INTERVALS = (1, 2, 5, 10, 30, 60)
