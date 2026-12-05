# Game assets

The WebGL renderer loads the Thermal, Electric and Venom family JSONs. The editable inputs are the part fragments in each family's `pieces/`, with the Blender recipes and GLBs used to create the models under each family.

To assemble the runtime assets from the fragments:

```sh
python3 art/merge_family.py thermal
python3 art/merge_family.py electric
python3 art/merge_family.py venom
node art/venom/bake_fit.mjs
npm run build
```

The Blender recipes can be run individually with `blender --background --factory-startup --python art/<family>/build_<part>.py`. Venom's helm, boots, cleaver and launcher are included in the fragments and as GLB source models.

[Audio credits and sources](audio/SOURCES.md)
