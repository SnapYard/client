import * as THREE from 'three'
import type { Sim } from '../../core/sim.ts'
import type { Person } from '../../core/character.ts'
import { staff, workshopDoor, benchSide } from '../../core/engineering/crew.ts'
import { type Job, sites, kitJobs, point } from '../../core/engineering/sites.ts'
import { boardingTime, feetOnPier, landing, raftAt } from '../../core/engineering/channel.ts'
import { contracts } from '../../core/engineering/contracts.ts'
import { greet, station } from '../../core/engineering/layout.ts'
import { NO_ROOFS } from '../../core/calm.ts'
import { waterHeight } from '../../core/water.ts'
import { Figure } from '../figure.ts'
import { elbows } from '../figure/elbows.ts'
import { PALM, palmTurn } from '../figure/hands.ts'
import { straighten } from '../figure/limb.ts'
import { drive, SAT, settle } from '../figure/riding.ts'
import type { Assets } from '../assets.ts'
import type { Workpiece } from './workpiece.ts'
import type { Foundry } from './foundry.ts'

const _turn = new THREE.Quaternion()

const home = new THREE.Vector3(),
  offset = new THREE.Vector3(),
  down = new THREE.Vector3(0, -1, 0)
const corner = point(sites.rescue, raftAt(0).x, 0, raftAt(0).z)
const steps = new THREE.Vector3().copy(point(sites.rescue, landing.x, landing.y + 0.015, landing.z + 0.88))
const cheer = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -2.14)
const fraction = (t: number, start: number, end: number) => THREE.MathUtils.clamp((t - start) / (end - start), 0, 1)

/** The people who ask for builds test them, too. Each driver's whole pose rides the test body's measured rotation. */
class Actor {
  readonly f: Figure
  private body: Person = {
    pos: new THREE.Vector3(),
    prev: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    yaw: 0,
    grounded: true,
    swimming: false,
    flying: false,
    gliding: false,
    landed: 0,
    bank: 0,
    nose: 0,
    normal: new THREE.Vector3(0, 1, 0),
    seat: null,
    roost: null,
    perch: null,
  }
  private greeting = 0
  private sit = 0
  private leap = 0
  private riding = false
  private turn = 0
  private aground = false
  private angle = new THREE.Quaternion()
  private seated = false
  private celebrating = false
  private readonly lent = { legs: 0, arms: 0, floor: 0 }
  constructor(a: Assets, scene: THREE.Scene, n: number) {
    this.f = new Figure(a, scene)
    this.f.wear(staff[n].look)
    this.f.root.scale.setScalar([1.08, 1, 1.025, 1.086, 1.075, 0.946][n])
    this.f.lent = this.lent
    /** How far the elbows of somebody with a tool in hand are bent. */
    const tool = staff[n].look.held?.[0] && staff[n].look.held[0] !== 'none' ? 0.09 : 0
    this.f.over = (b, body) => {
      const waving = Math.sin(this.greeting * 11)
      if (this.seated) {
        straighten(b)
        this.f.root.quaternion.copy(this.angle)
        b.legL.rotation.x = b.legR.rotation.x = 0
        settle(b, this.sit, this.f.root.scale.y)
        b.head.rotation.y = -0.33 * this.turn
        if (this.riding) {
          b.armL.rotation.set(0.43 + this.leap * 1.93, 0, -0.19 - this.leap * 0.62)
          b.armR.rotation.set(0.32 - this.leap * 1.17, 0, 0.23 + this.leap * 0.54)
          b.legL.rotation.x = 0.73 * this.leap
          b.legR.rotation.x = -0.54 * this.leap
        } else
          for (const [arm, hand, side] of [
            [b.armL, b.handL, -1],
            [b.armR, b.handR, 1],
          ] as const) {
            drive(arm, hand, side, 1, this.turn)
            palmTurn(side, 0, hand.quaternion)
          }
      } else if (this.aground || this.greeting > 0) {
        const up = this.aground ? 1 : Math.min(1, Math.max(0, this.greeting), Math.max(0, 2 - this.greeting)) * 1.5
        b.armL.rotation.set(2.74 * Math.min(1, up), 0, -Math.min(1, up) * (0.55 + waving * 0.339))
        b.handL.quaternion.slerp(palmTurn(-1, PALM.back, _turn), Math.min(1, up))
        if (this.aground || this.celebrating) palmTurn(1, PALM.back, b.handR.quaternion)
        b.head.rotation.z = 0.09 * waving
        if (this.aground || this.celebrating) b.armR.rotation.set(2.57, 0, 0.64 + waving * 0.31)
        this.lent.arms = this.lent.legs * (1 - Math.min(1, up))
        elbows(b, [0.1 * Math.min(1, up), this.aground || this.celebrating ? 0.1 : tool])
      } else {
        // Whoever carries a tool keeps that hand still, and both of them with it.
        b.armL.rotation.x = 0.153
        this.lent.arms = tool ? 0 : 1
        elbows(b, [tool, tool])
      }
      if (!this.lent.legs) return
      // The walk has a bob and a sway of its own.
      body.position.y = Math.min(0, body.position.y)
      body.rotation.z = 0
    }
  }
  hide() {
    this.f.root.visible = false
    this.f.rest_()
  }
  show(sim: Sim, dt: number) {
    this.f.root.visible = true
    this.body.prev.copy(this.body.pos)
    this.f.update(this.body, sim, dt, 0, false, 0)
  }
  walk(
    sim: Sim,
    dt: number,
    x: number,
    y: number,
    z: number,
    eye: THREE.Vector3,
    face: number,
    phase: number,
    party: boolean,
  ) {
    this.seated = false
    this.aground = false
    this.celebrating = party
    this.lent.legs = 1
    this.lent.floor = y
    const t = sim.time + phase,
      pose = this.body
    const range = Math.hypot(x - eye.x, y - eye.y, z - eye.z)
    const meeting = range < 10
    this.greeting = meeting ? Math.max(0, 2 - (t % 5.45)) : 0
    const swing = meeting ? 0 : Math.sin(t * 0.693) * 1.096
    pose.pos.set(x + Math.cos(face) * swing, y, z - Math.sin(face) * swing)
    pose.vel.set(meeting ? 0 : Math.cos(t * 0.693) * 0.751, 0, 0)
    const look = meeting ? Math.atan2(x - eye.x, z - eye.z) : face + Math.PI + Math.sin(0.42 * t) * 0.196
    pose.yaw +=
      Math.atan2(Math.sin(look - pose.yaw), Math.cos(look - pose.yaw)) *
      (this.f.root.visible ? 1 - Math.exp(-11 * dt) : 1)
    this.show(sim, dt)
  }
  private disembark(b: Workpiece, t: number, bow: boolean) {
    // Plant both feet on the bow before clearing the last gap. Both hops are
    // sampled from the run clock so a replay can go backwards through them.
    const forward = fraction(t, 0.03, 0.59),
      across = fraction(t, 0.71, feetOnPier)
    this.leap = 4 * (forward * (1 - forward) + across * (1 - across))
    const o = b.load
    offset
      .set(0.71, bow ? 0.59 : 0.18, -2.07)
      .applyQuaternion(o.quaternion)
      .add(o.position)
      .applyQuaternion(b.root.quaternion)
      .add(b.root.position)
    this.body.pos.lerp(offset, forward).lerp(steps, across)
    this.body.pos.y += this.leap * (across ? 0.92 : 1.29)
    this.angle.slerp(cheer, THREE.MathUtils.smoothstep(t, 1.05, 1.54))
    if (t >= 1.54) {
      this.seated = false
      this.aground = true
      this.greeting = t
      this.body.yaw = -2.14
    }
  }
  driver(sim: Sim, dt: number, b: Workpiece, raft?: THREE.Group, across = 1, bow = false) {
    const extra = (this.riding = !!raft)
    this.leap = 4 * across * (1 - across)
    const o = b.load,
      boat = b.job === 'flood' || b.job === 'rescue'
    this.seated = true
    this.aground = false
    this.lent.legs = this.lent.arms = 0
    this.sit = extra ? 0 : 1
    this.turn = b.showing?.steer ?? 0
    this.angle.copy(b.root.quaternion).multiply(o.quaternion)
    if (extra) offset.set(0.837, 0.177, 0.636)
    // On the seat, one plate up and in a car one stud back.
    else offset.set(0, 0.14 + SAT.y, SAT.z + (boat ? 0 : 0.35))
    this.body.pos
      .copy(offset.applyQuaternion(o.quaternion))
      .add(o.position)
      .applyQuaternion(b.root.quaternion)
      .add(b.root.position)
    if (raft && across < 1) {
      this.body.pos.lerp(home.copy(raft.position).addScaledVector(down, -0.467), 1 - across)
      this.body.pos.y += 1.23 * this.leap
    }
    const r = b.showing
    if (extra && r?.time && r.progress === 1) this.disembark(b, r.t - r.time, bow)
    this.body.vel.setScalar(0)
    this.show(sim, dt)
  }
  call(sim: Sim, dt: number, raft: THREE.Group) {
    this.seated = false
    this.aground = true
    this.lent.legs = this.lent.arms = 0
    this.greeting = sim.time
    this.body.pos.copy(raft.position).addScaledVector(down, -0.467)
    this.body.yaw = 2.78
    this.show(sim, dt)
  }
}

export class Crew {
  private hands: Actor[]
  private raft: THREE.Group
  private sim: Sim
  readonly materials: THREE.Material[]
  constructor(sim: Sim, a: Assets, scene: THREE.Scene, k: Foundry) {
    this.sim = sim
    this.hands = staff.map((_, i) => new Actor(a, scene, i))
    this.raft = k.place(scene, 'Raft', corner.x, 0, corner.z)
    this.materials = this.hands.flatMap(m => [...m.f.materials])
  }
  step(dt: number, eye: THREE.Vector3, focus: Job | null, parked: boolean, builds: Map<Job, Workpiece>) {
    const sim = this.sim,
      state = sim.engineering!
    const t = sim.time
    const boss = this.hands[0]
    const lesson = builds.get('delivery')!
    const steps = greet('delivery')
    if (lesson.showing && (!lesson.showing.done || (focus === 'delivery' && !parked))) boss.driver(sim, dt, lesson)
    else if (focus === 'delivery' || eye.distanceToSquared(home.copy(steps)) < 10 ** 2)
      boss.walk(
        sim,
        dt,
        steps.x,
        steps.y + 0.061,
        steps.z,
        eye,
        station('delivery').yaw,
        0.33,
        !!state.at('delivery').stars,
      )
    else if (eye.distanceToSquared(home.copy(workshopDoor)) < 44 ** 2)
      boss.walk(sim, dt, 0, workshopDoor.y, workshopDoor.z, eye, 0, 0.33, state.trophy)
    else boss.hide()
    for (const n of [1, 2, 3, 4]) {
      const beside = benchSide(eye, n)
      const close = eye.distanceToSquared(home.copy(greet(beside))) < 13 ** 2
      const driving = kitJobs.find(j => contracts[j].giver === n && state.shown(j)?.done === false)
      const job = focus && contracts[focus].giver === n ? focus : close ? beside : (driving ?? beside)
      const b = builds.get(job)!,
        r = b.showing
      const actor = this.hands[n]
      const s = station(job),
        at = greet(job)
      if (!b.root.visible && eye.distanceToSquared(home.copy(at)) > 40 ** 2) actor.hide()
      else if (r && (!r.done || (job === focus && !parked)) && job !== 'egg' && job !== 'lift') actor.driver(sim, dt, b)
      else if (eye.distanceToSquared(home.copy(at)) < 46 ** 2)
        actor.walk(sim, dt, at.x, at.y + 0.061, at.z, eye, s.yaw, n * 0.59, !!state.at(job).stars)
      else actor.hide()
    }
    const r = builds.get('rescue')!.showing
    const pip = this.hands[5]
    const ride = !!r?.stage && (!r.done || (focus === 'rescue' && !parked))
    this.raft.visible = eye.distanceToSquared(this.raft.position) < 85 ** 2
    const since = ride ? r!.t - r!.detail : 0
    const raft = raftAt(since)
    const x = sites.rescue.x - raft.x,
      z = sites.rescue.z - raft.z
    this.raft.position.set(x, waterHeight(x, z, t, NO_ROOFS), z)
    this.raft.rotation.z = 0.093 * Math.sin(t * 2.18)
    if (ride && since >= 0.24)
      pip.driver(
        sim,
        dt,
        builds.get('rescue')!,
        this.raft,
        fraction(since, 0.24, boardingTime),
        !!state.at('rescue').design[4],
      )
    else if (this.raft.visible) pip.call(sim, dt, this.raft)
    else pip.hide()
  }
}
