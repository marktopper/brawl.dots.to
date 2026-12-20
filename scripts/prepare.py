"""Run in Blender on the private Second Wind scene. Never save the input."""
import bpy as b
import numpy as np
from pathlib import Path
import json

out = Path(__file__).resolve().parents[1] / "public"
out.mkdir(exist_ok=True)
scene = b.context.scene
objects = b.data.objects
limits = {"Bram Copperfell":48000, "Embercleft":11000, "Briarback":38000}
scene.frame_set(1)

def points(obj):
    co = np.empty(len(obj.data.vertices)*3, dtype=np.float32)
    obj.data.vertices.foreach_get("co",co)
    return co.reshape(-1,3)

for name,target in limits.items():
    obj=objects[name]
    b.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    b.context.view_layer.objects.active=obj
    dec=obj.modifiers.new("Runtime","DECIMATE")
    dec.ratio=target/len(obj.data.polygons)
    b.ops.object.modifier_move_to_index(modifier=dec.name,index=0)
    b.ops.object.modifier_apply(modifier=dec.name)
    obj.data.validate()
    for layer in list(obj.data.color_attributes):
        if layer.name != "Paint":
            obj.data.color_attributes.remove(layer)
    b.ops.object.vertex_group_limit_total(group_select_mode="ALL",limit=4)
    b.ops.object.vertex_group_normalize_all(lock_active=False)
    print(name,len(obj.data.polygons),[g.name for g in obj.vertex_groups],flush=True)
    obj.data.color_attributes.active_color=obj.data.color_attributes["Paint"]
    obj.data.materials.clear()
    mat=b.data.materials.new(name+" paint")
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    color=nodes.new("ShaderNodeVertexColor")
    color.layer_name="Paint"
    shader=nodes.get("Principled BSDF")
    mat.node_tree.links.new(color.outputs["Color"],shader.inputs["Base Color"])
    shader.inputs["Roughness"].default_value=.79
    obj.data.materials.append(mat)

for file,actor,names in [("bram","Bram",["Bram Copperfell","Embercleft"]),("briar","Briarback",["Briarback"])]:
    scene.frame_set(1)
    b.ops.object.select_all(action="DESELECT")
    arm=objects[actor+" • Rigify"]
    arm.select_set(True)
    b.context.view_layer.objects.active=arm
    for name in names:
        objects[name].select_set(True)
    assert len(b.context.selected_objects)==len(names)+1
    result=b.ops.export_scene.gltf(filepath=str(out/(file+".glb")),export_format="GLB",
        use_selection=True,export_animations=True,export_animation_mode="SCENE",
        export_frame_range=True,export_def_bones=True,export_force_sampling=True,
        export_skins=True,export_all_influences=False,export_vertex_color="NAME",
        export_vertex_color_name="Paint",export_materials="EXPORT",export_cameras=False,export_lights=False)
    assert "FINISHED" in result
    obj=objects[names[-1]]
    v=points(obj)
    mask=(v[:,0]>.16)&(v[:,2]<-.59) if file=="bram" else v[:,0]>.62
    assert mask.sum()>0
    data=[]
    for frame in range(1,289):
        scene.frame_set(frame)
        dep=b.context.evaluated_depsgraph_get()
        def world(o,sel):
            e=o.evaluated_get(dep)
            m=np.array(e.matrix_world)
            return points(e)[sel]@m[:3,:3].T+m[:3,3]
        hit=world(obj,mask).mean(0)
        body=world(objects[names[0]],slice(None))
        base=arm.matrix_world.translation.x
        data.append([round(float(i),3) for i in [hit[0]-base,hit[2],body[:,0].min()-base,body[:,0].max()-base,body[:,2].max(),body[:,2].min()]])
    (out/(file+".json")).write_text(json.dumps(data,separators=(',',':')))
