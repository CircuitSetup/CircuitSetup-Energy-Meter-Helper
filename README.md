# CircuitSetup Energy Meter Helper

## Installation and updates

Requires Home Assistant 2026.8.0 or newer. The Helper panel and its WebSocket
commands require a Home Assistant administrator account. This includes live
readings, setup status and recovery information.

### Home Assistant 2026.11 and newer

1. Open **Settings → Marketplace** and select **Add from link**.
2. Enter `https://github.com/CircuitSetup/CircuitSetup-Energy-Meter-Helper` and
   select **Add**. If prompted for a type, select **Integration**.
3. Open **CircuitSetup Energy Meter Helper** and install it. Restart Home
   Assistant if requested.
4. Complete the setup dialog. If it does not open automatically, open
   **Settings → Devices & services → Add integration** and select
   **CircuitSetup Energy Meter Helper**.

### Home Assistant 2026.8–2026.10

Add this repository in **HACS → Custom repositories**, with category
**Integration**, then download **CircuitSetup Energy Meter Helper** and restart
Home Assistant. Add the integration under **Settings → Devices & services**.

[Open this repository in HACS or the Marketplace](https://my.home-assistant.io/redirect/hacs_repository/?owner=CircuitSetup&repository=CircuitSetup-Energy-Meter-Helper&category=integration).

When upgrading to Home Assistant 2026.11, the Marketplace automatically takes
over installed HACS repositories and their update entities. You do not need to
reinstall the Helper. Find future updates under **Settings → Updates**. See
[Coming from HACS](https://rc.home-assistant.io/integrations/marketplace/#coming-from-hacs)
for the migration details.

## Guided meter setup

For a **new meter**, use the USB installation controls, discover or import
the meter, and configure its electrical settings and CTs. Review the changes
before installing. Calibration is optional.

For an **existing meter**, Helper opens unfinished work first. Otherwise the
meter home shows connection status, firmware, configuration file and the last
verified calibration when known. Choose a task or switch meters. If the meter
is offline, reconnect it and use **Retry connection**.

- **Edit circuits** shows six CTs per board. Search by name or CT number, open
  the connector map, or select several CTs across boards to change their use,
  role or model together. Review the selection before applying it. Use **Undo**
  for one channel or **Discard all edits** to start over. A **Fix CT** button
  takes you to the field blocking review, even on another board.
- **Configure meter** opens the electrical profile and reporting settings.
  For an externally managed file, review the existing configuration before
  choosing to edit it. Helper preserves YAML it does not own.
- **Manage totals** is optional. Review default outputs and suggested totals
  or start a new total by purpose. Check the formula and overlapping sources.
  Hidden power and current measurements can still supply other totals.
  Removing a kWh sensor can affect the Energy dashboard and future statistics.
- **Live readings** shows current and power where the meter exposes them.
  To identify a circuit, keep loads steady for three fresh samples, capture
  a baseline, switch an appliance on or off, and compare the changes.
  Other loads can change at the same time. Confirm the CT yourself. Selecting
  two CTs adds L1 and L2 names to the meter draft. Nothing is installed.
  If readings stop, Helper retries the connection up to three times. Select
  **Retry connection** to try immediately. Capture a new baseline after reconnecting.
- **Calibrate** uses saved meter settings. Without an editable ESPHome Device
  Builder file, readings and calibration remain available. Editing circuits,
  measurement packages and totals requires an editable configuration.

### Choosing where to save names

**Home Assistant names only** keeps a separate draft. Review each eligible
sensor and entity ID, then select **Save Home Assistant names**. Helper keeps
existing custom names unless you explicitly include them in a new review.
Only verified individual CT sensors are eligible, including energy sensors
when their source can be confirmed. If a name in Device Builder conflicts
with the channel reported by the meter, Helper skips the affected sensors.
Display-name edits leave entity IDs,
history and firmware unchanged. If some edits fail, review the remaining names
before retrying.

**Meter configuration** changes the ESPHome source. Choose **Review
configuration changes**, check the changes by board and their Home Assistant
impact, then **Save and validate configuration**, **Build firmware**, and
**Install on meter**. Wait for verification. When the file is unchanged, Helper
can save its settings without an upload.

Drafts are scoped to the signed-in user, Helper entry, meter and browser tab.
Reloading the same tab can restore them when session storage is available.
You can resume a partially configured total. Finish choosing its sources before review.
Closing the tab can lose unsaved edits. If the source changes, review the
previous draft before discarding it and reapplying the edits you still want.
Confirmations must be made again. **Continue to calibration with saved
settings** leaves circuit edits unapplied and uses the installed CT multipliers.

### Calibration

Choose **Calibrate voltage and current** to retain existing offsets, or open
**Advanced calibration** and choose **Include offset calibration** to calibrate
offsets, voltage, then current. Select **Continue to calibration** to start.
Skipping or partially completing offsets keeps the remaining gain calibration
available. Compare live readings to a trusted reference, then run the stability
check. A predicted value is an estimate. The measured result requires a fresh
sample after the run. The Helper checks stability before writing gains and
verifies saved calibration after restart. If a gain run needs recovery,
reopening the panel returns to the affected calibration step.

After calibration, choose **Keep calibration on meter** for meter-flash
persistence, or **Save to ESPHome and install** to persist it in the configuration.
Installing firmware can replace flash-only calibration values, so review the
summary before installing. The Helper completes a gain handoff only when
firmware can confirm that flash was cleared and the configured gains are active.
ESPHome's updated ATM90E32 component reports that confirmation and can verify both
saved offset tables when the Helper reconnects. [ESPHome PR #22281](https://github.com/esphome/esphome/pull/22281)

Current native offset preparation does not create a configuration transaction.
Historical preparation can require a private backup and a reviewed zero-offset
installation before an explicit calibration run. Final offset persistence still
requires the reviewed installation and reconciliation. Configuration confirmation
does not claim register readback; firmware with offset verification can separately
report verified register evidence.

Offset preparation requires complete per-chip tables from a fresh diagnostic
dump. Stock ESPHome 2026.8.2 omits these tables before the first offset calibration,
so first-time preparation is unavailable on that firmware. Missing tables are
never treated as zero, and the helper does not press Clear to discover them.
Firmware with read-only offset-table reporting is required for this path;
**Skip offset calibration** continues with voltage/current calibration.

Legacy migration is always opt-in. Adopting a legacy configuration marks only the helper-managed parts; unrelated YAML remains untouched.

See [Meter totals](docs/totals.md) for default, Mains, and hierarchical total behavior.
## ESPHome Device Builder selection

If no supported builder is installed, setup shows installation instructions and
links to the [ESPHome installation guide](https://esphome.io/install/). Install and
start the app, then submit to retry detection, or explicitly continue without it
for calibration-only use. The integration options and unavailable-builder repair
also explain where to install it.

The Helper discovers installed official ESPHome Device Builder apps (stable,
beta, and dev). With one installed, it uses that app automatically. With multiple
installed, choose one during setup or under **Settings → Devices & services →
CircuitSetup Energy Meter Helper → Configure**. The selector shows the installed
version and state; saving a different choice reloads the Helper.

Start the selected app before saving your choice. If you install or start a
builder after the Helper has loaded, reload the Helper integration to rediscover
it. A stopped or removed selection is never
silently replaced by another channel. If an existing Helper installation has
multiple builders and no saved choice, setup waits until you select one in
Configure. Finish any active calibration or build before changing builders.

If a Device Builder connection fails during startup, the Helper retries automatically.

This selection controls configuration, compilation, and OTA uploads. Initial USB
installation still uses the prebuilt binaries from
[CircuitSetup ESPWebInstaller](https://circuitsetup.github.io/ESPWebInstaller/).

