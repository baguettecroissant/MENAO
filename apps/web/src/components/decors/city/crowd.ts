import {
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector4,
  type IUniform,
  type Texture,
} from "three";
import { chance, REACH, seaside, SHEET, sidewalk, type Step } from "./crowd-cast";
import { CLUMSY, clumsyAt } from "./crowd-clumsy";
import { CROWD_FRAGMENT, CROWD_VERTEX } from "./crowd-shaders";

export type CrowdAssets = { people: Texture; peopleMask: Texture };
type Uniforms = Record<string, IUniform>;

/** Nature de l'image, plus un pour son ombre au sol. */
const WALKER = 0;
const BIKE = 2;
const STAR = 4;

/**
 * La vie sur la promenade (F-351) : une seule planche d'images, calculée avec la ville. Deux
 * groupes : le trottoir des façades, derrière les voitures, et le bord de mer, devant.
 */
export class Crowd {
  front: Mesh;
  back: Mesh;
  private grow: number;
  private uStar = { value: new Vector4() };
  private uPlanted = { value: 0 };

  /** `scenery` : le plan des palmiers et des chaises bleues, pour passer derrière les chaises. */
  constructor(assets: CrowdAssets, shared: Uniforms, scenery: Uniforms, tall: boolean) {
    // Un peu plus grands sur un téléphone, pour qu'on les voie vivre.
    this.grow = tall ? 1.2 : 1;
    const uniforms: Uniforms = {
      ...shared,
      uPeople: { value: assets.people },
      uPeopleAlpha: { value: assets.peopleMask },
      uSheet: { value: new Vector2(SHEET.w, SHEET.h) },
      uGrow: { value: this.grow },
      // Demi-largeur du téléphone planté, pour son ombre.
      uPhone: { value: tall ? 8.7 : 6.7 },
      uPlanted: this.uPlanted,
      uStar: this.uStar,
    };
    this.back = this.mesh(this.rows(sidewalk(tall)), uniforms);
    this.back.renderOrder = 9;
    const clumsy = {
      lane: CLUMSY.lane,
      way: [CLUMSY.lane, 1, 0, 0],
      cell: [...CLUMSY.at, ...CLUMSY.size],
      gait: [1, 1, CLUMSY.middle, 1],
      span: [-REACH, REACH],
      kind: STAR,
    };
    this.front = this.mesh([...this.rows(seaside()), clumsy], { ...uniforms, ...scenery }, true);
    this.front.renderOrder = 12;
  }

  play(time: number, planted: number) {
    this.uStar.value.set(...clumsyAt(time, this.grow));
    this.uPlanted.value = planted;
  }

  private rows(steps: readonly Step[]) {
    return steps.map(({ look, way, pace, at, ahead, lane, span }, i) => ({
      lane,
      way: [lane, way * pace, at + ahead * way * this.grow, chance(i + 40)],
      cell: [...look.at, ...look.size],
      gait: [look.stride, look.poses, look.middle, look.faces * way],
      span: [...span],
      kind: look.poses === 12 ? BIKE : WALKER,
    }));
  }

  /** Les ombres d'abord, puis les corps, du plus loin au plus près. */
  private mesh(rows: ReturnType<Crowd["rows"]>, uniforms: Uniforms, front = false) {
    rows.sort((a, b) => b.lane - a.lane);
    const all = [...rows.map((row) => ({ ...row, kind: row.kind + 1 })), ...rows];
    const g = new InstancedBufferGeometry();
    const quad = new PlaneGeometry(1, 1).translate(0, 0.5, 0);
    g.index = quad.index;
    g.setAttribute("position", quad.attributes.position!);
    for (const name of ["way", "cell", "gait", "span", "kind"] as const) {
      const values = all.map((row) => [row[name]].flat());
      g.setAttribute(
        name,
        new InstancedBufferAttribute(new Float32Array(values.flat()), values[0]!.length),
      );
    }
    const mesh = new Mesh(
      g,
      new ShaderMaterial({
        uniforms,
        defines: front ? { CHAIRS: "" } : {},
        vertexShader: CROWD_VERTEX,
        fragmentShader: CROWD_FRAGMENT,
        transparent: true,
        depthWrite: false,
        // Au bord de mer : cachés par le téléphone quand ils passent derrière.
        depthTest: front,
        side: DoubleSide,
      }),
    );
    mesh.frustumCulled = false;
    return mesh;
  }
}
