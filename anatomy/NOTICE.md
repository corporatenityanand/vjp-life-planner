# 3D anatomy model

`muscles.glb` (393 named muscles) and `bones.glb` (skeleton, merged) are used by the Workouts tab.

They are derived from:

- **BodyParts3D**, © The Database Center for Life Science, licensed under
  [CC Attribution-Share Alike 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en).
  https://lifesciencedb.jp/bp3d/
- **Z-Anatomy** by Gauthier Kervyn, licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
  https://www.z-anatomy.com/

The meshes were taken from the aligned, per-muscle export in
[JohanBellander/BodyExplorer](https://github.com/JohanBellander/BodyExplorer) (`public/anatomy.glb`, `public/skeleton.glb`).
Changes made here: removed 74 internal structures (larynx, eye, pelvic floor, membranes), simplified to about
30 % (muscles) and 20 % (bones) of the triangles, merged the bones into one mesh, quantized and compressed with
meshopt (EXT_meshopt_compression).

These two files stay under the ShareAlike licences above (CC BY-SA 2.1 JP for the BodyParts3D meshes, CC BY-SA 4.0
for the Z-Anatomy meshes). The licence covers these model files only, not the rest of the app's code.
