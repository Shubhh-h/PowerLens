import {expect,test} from 'vitest'
import {diagnose,stale} from './rules'
import type {Metric} from './main'
test('no finding for missing sensors or suspended GPU',()=>expect(diagnose([{id:'GPU NVIDIA · State',value:'suspended'},{id:'Battery · Health',value:null}] as Metric[])).toEqual([]))
test('capacity evidence',()=>expect(diagnose([{id:'Battery · Health',value:'70'}] as Metric[])[0].limit).toContain('calibration'))
test('expired',()=>expect(stale(100,230)).toBe(true))
