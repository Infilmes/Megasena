import test from 'node:test';
import assert from 'node:assert/strict';
import {NativePresentationSession} from './nativePresentationSession.ts';
test('GPU initialization does not consume presentation time',()=>{const session=new NativePresentationSession();assert.equal(session.startedAt,null);assert.equal(session.progress(12000),0);assert.equal(session.present(12000),true);assert.equal(session.present(12001),false);assert.equal(session.progress(14200),0);assert.equal(session.progress(16000),1);assert.equal(session.finish(),true);assert.equal(session.finish(),false)});
test('touch before first frame is deferred and then dissolves rather than closing abruptly',()=>{const session=new NativePresentationSession();session.reveal(10);assert.equal(session.progress(5000),0);assert.equal(session.present(5000),true);assert.equal(session.progress(5000),0);assert.ok(session.progress(5180)>0&&session.progress(5180)<1);assert.equal(session.progress(5360),1)});
test('failed or closed session cannot announce a later frame',()=>{const session=new NativePresentationSession();assert.equal(session.finish(),true);assert.equal(session.present(200),false);session.reveal(250);assert.equal(session.startedAt,null);assert.equal(session.progress(300),1)});

import {PageVisit} from './pageVisit.ts';
import './playbackControls.test.ts';
test('illustration is not reopened during the same visit but can present again after revisiting',()=>{const v=new PageVisit();v.enter(3);assert.equal(v.has(3),false);v.mark(3);v.enter(3);assert.equal(v.has(3),true);v.enter(4);v.mark(3);assert.equal(v.has(4),false);v.enter(3);assert.equal(v.has(3),false);v.mark(3);v.reset();assert.equal(v.has(3),false)});
