# iPhone

Open `MechaNFC.xcodeproj` in Xcode and select the **MechaNFC** scheme. For a physical iPhone, choose your Apple signing team and a unique bundle identifier in **Signing & Capabilities**.

To refresh the bundled game, install and launch it on a connected iPhone:

```sh
./tools/install.sh --team YOUR_TEAM_ID --bundle-id com.example.mechanfc
```

The standard build uses the in-game card draw at the scan station. For hardware scanning, add `--nfc` with a team and provisioning profile that support NFC Tag Reading.
