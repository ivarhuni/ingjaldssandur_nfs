import * as T from 'three'

// A scene wraps shaders, scales reflections and poses the parts of whatever it
// draws. Remember a model as it left its builder, so a later scene can take it
// over as if it had just been built.

type Shared = {clone():unknown, copy(value:unknown):unknown}
const copied = (value:unknown): value is Shared => value instanceof T.Color || value instanceof T.Vector2 ||
  value instanceof T.Vector3 || value instanceof T.Vector4 || value instanceof T.Matrix3 || value instanceof T.Matrix4
const turned = (value:unknown) => value instanceof T.Euler || value instanceof T.Quaternion
const plain = (value:unknown): value is Record<string,unknown> =>
  !!value && (Object.getPrototypeOf(value)===Object.prototype)

// How to put one field's content back. The object in the field keeps its
// identity: shaders and animation closures hold on to it.
function content(value:unknown):(()=>void)|undefined {
  if(copied(value)) {
    const saved=value.clone()
    return ()=>{value.copy(saved)}
  }
  // Euler and quaternion follow each other through callbacks, which round.
  if(turned(value) || value instanceof T.Layers) {
    const saved={...value}
    return ()=>{Object.assign(value,saved)}
  }
  if(Array.isArray(value)) {
    const saved=value.slice()
    return ()=>{value.splice(0,value.length,...saved)}
  }
  if(plain(value)) return fields(value)
}

// The renderer counts versions and the tree is rebuilt on its own.
const passed = new Set(['version','parent','children'])

function fields(target:object) {
  const own=target as Record<string,unknown>
  const saved=Object.keys(own).filter(key=>!passed.has(key)).map(key=>({key,value:own[key],fill:content(own[key])}))
  const known=new Set(saved.map(({key})=>key))
  return ()=>{
    for(const key of Object.keys(own)) if(!known.has(key) && !passed.has(key)) delete own[key]
    for(const {key,value,fill} of saved) {
      if(own[key]!==value) own[key]=value
      fill?.()
    }
  }
}

export function materialsOf(root:T.Object3D) {
  const materials=new Set<T.Material>()
  root.traverse(node=>{
    if(!(node instanceof T.Mesh || node instanceof T.Sprite || node instanceof T.Line || node instanceof T.Points)) return
    for(const material of Array.isArray(node.material) ? node.material : [node.material]) materials.add(material)
  })
  return materials
}

/** Returns the function that puts the model back. It hands over what was added to the tree since. */
export function pristine(root:T.Object3D) {
  const tree:{node:T.Object3D, children:T.Object3D[]}[]=[]
  root.traverse(node=>tree.push({node,children:node.children.slice()}))
  const ours=new Set(tree.map(({node})=>node))
  const restore=[...tree.map(({node})=>fields(node)),...[...materialsOf(root)].map(fields)]
  return ():T.Object3D[]=>{
    const added=tree.flatMap(({node})=>node.children.filter(child=>!ours.has(child)))
    for(const {node,children} of tree) {
      node.children.splice(0,node.children.length,...children)
      for(const child of children) child.parent=node
    }
    for(const child of added) child.parent=null
    for(const put of restore) put()
    return added
  }
}
