import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const read=(p:string)=>readFileSync(resolve(process.cwd(),p),'utf8');
const landing=read('src/pages/Landing.tsx');
describe('front page premium geometry (Bert Dec 18)',()=>{
  it('audience cards equal columns with pinned workflow and CTA',()=>{
    expect(landing).toContain('lg:grid-cols-3');
    expect(landing).toContain('flex h-full flex-col rounded-3xl');
    expect(landing).toContain('lg:min-h-[106px]');
    expect(landing).not.toContain('md:order-2');
  });
  it('tools grid is full 3x2, no orphan slot',()=>{
    expect(landing).toContain("key: 'find-work'");
    expect(landing).toContain('min-h-[146px]');
  });
  it('hero metrics are equal cells, no orphan wraps',()=>{
    expect(landing).toContain('min-h-[96px]');
    expect(landing).toContain('1,000 mi');
    expect(landing).not.toContain('900 loaded + 100 empty</dd>');
  });
  it('uniform section rhythm',()=>{
    expect(landing).not.toContain('py-14 sm:py-20');
    expect(landing).toContain('py-16 sm:py-20');
  });
});
