import * as T from 'three'
import { aheadNow, begun, finished } from './ahead'
import { clearAerial, holdAerial } from './aerial-fog'
import { courseStory } from './course-story'
import { FieldBales } from './field-bales'
import { setGrade } from './grade'
import { activateGraphics, activeGraphics, graphics, holdGraphics } from './graphics'
import { isIcelandic } from './i18n'
import { lampField } from './lamp-field'
import { lampsIn } from './lamp-places'
import { laidOver, linkLate, withTheWorld } from './late-light'
import { kindOf, linkAhead, linkCasters } from './link-ahead'
import { dressForLamps } from './night-surfaces'
import { shortenAhead } from './paint-list'
import type { Profile } from './profile'
import { resetRoad, roadSteps } from './road'
import { roughArt } from './rough-art'
import { heathSteps } from './toy-heath'
import { RoadLights } from './road-reflections'
import { assetsUnder, dispose, type Asset } from './scene-assets'
import { scenerySteps } from './scenery'
import { applySeason } from './season'
import { Shadows } from './shadows'
import { applySkyLighting, skySteps, type SkyLight } from './sky'
import { advance, type Steps } from './steps'
import { stuntSteps, type Prizes } from './stunt-course'
import { sameCourse, terrainFor, terrainSteps } from './terrain-height'
import { filterSurfaces } from './texture-filter'
import type { Track } from './types'
import { reflectionSteps, skylineSteps, type valleyReflections } from './valley-reflections'
import { headlightsOff, setNight } from './vehicle-light'
import { anchorLandscape, resetWorld, worldSteps } from './world'

// Everything a race drives through: sky, light, road, land, farms and set
// pieces, in a scene of its own. It holds nothing of the race itself, so the
// next race on the same course drives through the same one, and the menu can
// build the one that comes next while nobody is waiting.

export type ValleyPlan = Readonly<{
  track:Track, light:SkyLight, winter:boolean
  /** A grid of cars lights itself. A lone car needs no such lamps. */
  rivals:boolean
  /** None on the open road, which has no set pieces. */
  prizes?:Prizes
  filter:number
  profile:Profile
}>

const keyOf = ({track,light,winter,rivals,prizes,filter,profile}:ValleyPlan) =>
  JSON.stringify([track.id,track.laps,track.openSides,light,winter,rivals,prizes,filter,profile.quality,graphics(profile),isIcelandic()])

/** A stand-in for the headlights while the shaders are linked. The light count is part of every one. */
const lamp = () => new T.SpotLight(0xe1f4ff,1,52,.47,.82,1.42)

export type Valley = ReturnType<typeof valleySteps> extends Steps<infer V> ? V : never

export function* valleySteps(canvas:T.WebGLRenderer, view:T.Camera, room:T.Texture, plan:ValleyPlan) {
  const {track,light,winter,prizes} = plan
  const scene = new T.Scene(), roots:T.Object3D[] = []
  let reflected:ReturnType<typeof valleyReflections>|undefined, whole = false
  function discard() {
    reflected?.dispose()
    for(const root of [scene,...roots]) dispose(root)
  }
  try {
    yield* terrainSteps(track)
    yield* skylineSteps(track)
    applySkyLighting(scene,track,light,winter)
    const sky = yield* skySteps(track,light,winter)
    roots.push(sky.root)
    const aerial = holdAerial()
    const fog = scene.fog = new T.FogExp2(sky.fog,sky.density)
    sky.lend(fog)
    const lights = new RoadLights()
    yield
    // The sea and the bodywork use the same sky exposure.
    reflected = yield* reflectionSteps(canvas,sky.root,track,plan.rivals ? light : undefined,scene.environmentIntensity)
    const {outdoor} = reflected
    // The outdoor sky was already convolved for vehicle paint. Let the
    // valley's standard materials share that light instead of the workshop.
    // Lighter presets keep the workshop's. It is part of every shader here.
    scene.environment = outdoor ?? room
    yield
    // Set up the final light counts and shadow mode before linking. Heading
    // straight into a race adds the headlights to the program variants.
    // By day no program has a word about lamps in it.
    const lamps = light==='day' ? [] : [lamp(),lamp()]
    // The first carries the map of everybody else's lamps.
    if(lamps[0]) lamps[0].map = lampField.texture
    for(const beam of lamps) scene.add(beam,beam.target)
    const shadows = new Shadows(canvas,scene,plan.profile,light,track,sky.clouds)
    yield
    const road = yield* roadSteps(track,light,lights,reflected,winter)
    roots.push(road)
    // Start only the shared surface programs. While the driver links them,
    // the CPU can still place grass, stones, buildings and the starting grid.
    const world = yield* worldSteps(track,light,reflected.sky,function*(surfaces):Steps<void> {
      roots.push(surfaces)
      for(const part of [surfaces,road.pavement]) {
        applySeason(part,light,winter)
        dressForLamps(part,light)
        shadows.prepare(part)
      }
      for(const part of [surfaces,road.pavement,sky.root]) {
        yield
        linkAhead(canvas,part,view,scene)
      }
      canvas.getContext().flush()
    },winter)
    yield
    const farm = yield* scenerySteps(track,light,winter)
    roots.push(farm)
    yield
    const stunts = prizes ? yield* stuntSteps(track,light,winter,prizes,reflected) : undefined
    const parts:T.Object3D[] = [sky.root,world,road,farm]
    for(const part of parts) {
      yield
      applySeason(part,light,winter)
      filterSurfaces(part,plan.filter)
    }
    // What a car can play with beside the road.
    yield
    const toys = track.openSides ? yield* heathSteps(track,light,winter) : undefined
    yield
    const heath = track.openSides ? roughArt(track,light,winter,toys) : undefined
    if(heath) {
      roots.push(heath.root)
      parts.push(heath.root)
    }
    // What happens on the road itself, lap by lap.
    yield
    const story = prizes ? courseStory(track,light,winter) : undefined
    if(story) {
      roots.push(story.root)
      parts.push(story.root)
    }
    const bales = FieldBales.of(farm.userData.rolls ?? [],light,winter,terrainFor(track).height)
    if(bales) {
      roots.push(bales.root)
      parts.push(bales.root)
    }
    // The set pieces bring their own winter.
    if(stunts) {
      roots.push(stunts.root)
      parts.push(stunts.root)
    }
    for(const part of parts) dressForLamps(part,light)
    for(const part of parts) {
      yield
      shadows.prepare(part)
    }
    yield* linkSteps(canvas,view,scene,parts)
    scene.add(...parts)
    if(prizes && activeGraphics().shader==='high') aheadNow('short shapes',()=>shortenAhead(parts.filter(part=>part!==sky.root)))
    const burning = light==='day' ? [] : lampsIn(parts)
    anchorLandscape(scene,world,farm)
    const nodes = new Set(scene.children)
    // A level that was on the screen is left a little later than it is entered.
    const levels:[T.Object3D,boolean][] = []
    const decks:T.Vector4[] = []
    scene.traverse(node=>{
      if(node instanceof T.LOD) for(const {object} of node.levels) levels.push([object,object.visible])
      // The bridge the water mirrored last. Nothing until the first draw.
      if(node instanceof T.Mesh && node.material instanceof T.ShaderMaterial)
        for(const name of ['deckCentre','deckAcross']) if(node.material.uniforms[name]?.value) decks.push(node.material.uniforms[name].value)
    })
    let assets:ReadonlySet<Asset>|undefined
    const reflections = reflected
    whole = true
    const valley = {
      plan, key:keyOf(plan), scene, sky, reflected:reflections, lights, shadows, road, world, farm, stunts, heath, story, bales,
      /** A start drew all of it once behind the loading screen. */
      warm:false,
      /** Hand it to a race, at the moment a new one begins. */
      enter(beams:readonly T.SpotLight[]) {
        for(const beam of lamps) scene.remove(beam,beam.target)
        if(light!=='day') for(const beam of beams) scene.add(beam,beam.target)
        headlightsOff()
        setNight(light)
        lampField.furnish(burning)
        aerial()
        setGrade(light,winter)
        shadows.configure()
        sky.reset()
        resetRoad(road)
        resetWorld(world)
        stunts?.reset()
        heath?.reset()
        story?.reset()
        bales?.reset()
        for(const [object,visible] of levels) object.visible = visible
        for(const deck of decks) deck.multiplyScalar(0)
        for(const part of parts) part.userData.warm = !this.warm
      },
      /** What the race has put in the scene, as one tree to prepare or to compile. */
      guests() {
        const group = new T.Group()
        // Three counts the lights of both trees. These are in the scene already.
        group.traverseVisible = () => {}
        for(const node of scene.children) if(!nodes.has(node) && !(node instanceof T.SpotLight)) group.children.push(node)
        return group
      },
      /** The race is over. Returns everything it brought along, taken out of the scene. */
      leave(beams:readonly T.SpotLight[]) {
        for(const beam of beams) scene.remove(beam,beam.target)
        headlightsOff()
        lampField.furnish([])
        const rest = new T.Group()
        for(const node of scene.children.slice()) if(!nodes.has(node)) rest.add(node)
        for(const beam of lamps) scene.add(beam,beam.target)
        clearAerial()
        reflections.release()
        // The largest map by far is redrawn every frame. Make it again.
        scene.traverseVisible(node=>{
          if(!(node instanceof T.DirectionalLight) || !node.shadow.map) return
          node.shadow.dispose()
          node.shadow.map = null
        })
        return rest
      },
      /** The buffers and maps a guest may share. They stay when it leaves. */
      get assets() { return assets ??= new Set(parts.flatMap(part=>[...assetsUnder(part)])) },
      /** Programs, when given, collect the materials. The driver still polls them. */
      dispose(programs?:Set<T.Material>) {
        reflections.dispose()
        shadows.dispose()
        dispose(scene,programs)
      },
    }
    return valley
  } finally {
    if(!whole) discard()
  }
}

// Link a few materials at a time. The scene holds nothing but its lights
// until then, so each call has little to walk through. What cannot be linked
// here is linked by its first draw, and after a few of those all the rest is.
export function* linkSteps(canvas:T.WebGLRenderer, view:T.Camera, scene:T.Scene, parts:readonly T.Object3D[]):Steps<void> {
  const seen = new Map<T.Material,Set<string>>(), batch = new T.Group()
  let patience = 3
  const link = () => {
    const late = laidOver(), went = linkAhead(canvas,withTheWorld(batch,late),view,scene)
    if(!linkLate(canvas,view,batch,late) || !went) patience--
    canvas.getContext().flush()
  }
  const drawn:T.Object3D[] = []
  for(const part of parts) part.traverse(node=>{ if((node as Partial<T.Mesh>).material) drawn.push(node) })
  for(const node of drawn) {
    const {material} = node as T.Mesh
    const all = Array.isArray(material) ? material : [material]
    // The same surface on a mesh of another kind is another program.
    const kind = kindOf(node)
    if(all.every(one=>seen.get(one)?.has(kind))) continue
    for(const one of all) {
      const kinds = seen.get(one)
      if(kinds) kinds.add(kind)
      else seen.set(one,new Set([kind]))
    }
    // Only this node: its children have their turn.
    const {children} = node
    node.children = []
    batch.children.push(node)
    try { link() } finally {
      batch.children.length = 0
      node.children = children
    }
    if(!patience) break
    yield
  }
  linkCasters(canvas,parts,view,scene)
}

/** Resume gives a draft back the look it had when its last slice ended. */
type Draft = {key:string, track:Track, steps:Steps<Valley>, valley?:Valley, resume():void}

/** The valley of the last race, and the one being built for the next. */
export class Valleys {
  private lent?:Valley
  private kept?:Valley
  private draft?:Draft
  /** Valleys built, driven again and dropped. */
  readonly counts = {built:0, reused:0, dropped:0}
  constructor(private readonly canvas:T.WebGLRenderer, private readonly view:T.Camera, private readonly room:()=>T.Texture,
    /** Called while a valley that waited still stands: whoever works on it stops. */
    private readonly leaving?:(valley:Valley)=>void) {}

  private fits(valley:Valley|undefined, plan:ValleyPlan) {
    return !!valley && valley.key===keyOf(plan) && sameCourse(valley.plan.track,plan.track)
  }
  private build(plan:ValleyPlan) {
    this.counts.built++
    return valleySteps(this.canvas,this.view,this.room(),plan)
  }
  private start(plan:ValleyPlan) {
    return this.draft = {key:keyOf(plan), track:plan.track, steps:begun('valley',this.build(plan)),
      resume:()=>{ this.canvas.shadowMap.enabled = false }} as Draft
  }
  /** Everything shared by all scenes that building one changes. */
  private look() {
    const {shadowMap} = this.canvas, {enabled,type} = shadowMap, aerial = holdAerial()
    return () => {
      aerial()
      shadowMap.enabled = enabled
      shadowMap.type = type
    }
  }

  /** The one that waits for this plan, whole. */
  waiting(plan:ValleyPlan) { return [this.kept,this.draft?.valley].find(valley=>this.fits(valley,plan)) }

  /** Work on the next valley in idle time. True when it waits here, whole, and there was nothing to do. */
  prepare(plan:ValleyPlan, budgetMs:number) {
    if(this.fits(this.lent,plan) || this.fits(this.kept,plan)) return true
    let draft = this.draft
    if(draft && (draft.key!==keyOf(plan) || !sameCourse(draft.track,plan.track))) {
      this.dropDraft()
      draft = undefined
    }
    draft ??= this.start(plan)
    if(draft.valley) return true
    // The menu or a replay is on the screen. Leave the look it has.
    const screen = this.look(), held = holdGraphics()
    activateGraphics(plan.profile)
    draft.resume()
    try {
      const step = advance(draft.steps,budgetMs)
      if(step.done) draft.valley = step.value
    } catch(error) {
      this.draft = undefined
      throw error
    } finally {
      draft.resume = this.look()
      held()
      screen()
    }
    return false
  }

  /** The valley for a race that starts now. The graphics are active by then. */
  open(plan:ValleyPlan) {
    if(this.fits(this.kept,plan)) {
      const {kept} = this
      this.kept = undefined
      this.counts.reused++
      return this.lent = kept!
    }
    if(this.draft && (this.draft.key!==keyOf(plan) || !sameCourse(this.draft.track,plan.track))) this.dropDraft()
    const {draft} = this
    this.draft = undefined
    if(draft?.valley) return this.lent = draft.valley
    draft?.resume()
    return this.lent = finished(draft?.steps,()=>{
      this.canvas.shadowMap.enabled = false
      return this.build(plan)
    },'the valley')
  }

  /** The race is over: hold on to its valley, and no other. */
  keep(valley:Valley) {
    this.drop()
    this.kept = valley
    this.lent = undefined
  }

  /** The race was called off while its shaders were still linking. */
  abandon(valley:Valley, programs:Set<T.Material>) {
    valley.dispose(programs)
    this.lent = undefined
    this.counts.dropped++
  }

  /** Another scene is on the screen and has linked its shaders. Free the last one's. */
  drop() {
    if(!this.kept) return
    this.leaving?.(this.kept)
    this.kept.dispose()
    this.kept = undefined
    this.counts.dropped++
  }
  private dropDraft() {
    const {draft} = this
    this.draft = undefined
    if(!draft) return
    this.counts.dropped++
    if(draft.valley) {
      this.leaving?.(draft.valley)
      draft.valley.dispose()
    } else draft.steps.return(undefined as never)
  }
  clear() {
    this.drop()
    this.dropDraft()
  }
}
