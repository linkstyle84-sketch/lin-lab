#!/usr/bin/env node
/*
 * 게시판 정적 캐시(guide/board-data) 이메일 정리 스크립트
 *
 * 정적 캐시의 글/댓글 객체에는 예전에 "author_email" 이 그대로 구워져 있었다.
 * 이 스크립트는 그 값을 지우고, 같은 자리에 작성자 UUID(author_id)와 등급(author_grade)을 넣는다.
 *  - author_id  : Supabase posts/comments 행의 author_id (읽기 전용 REST)
 *  - author_grade: rpc member_grades_for 결과의 grade (MEMBER_RANKS 키)
 *
 * 원칙
 *  - 이메일은 파일에 남기지 않고, 화면 출력에도 절대 찍지 않는다(집계만 출력).
 *  - 다른 필드·필드 순서·파일 포맷(압축/들여쓰기)은 건드리지 않는다.
 *  - author_id를 확정하지 못한 객체가 있으면 아무 파일도 쓰지 않고 실패한다.
 *
 * 사용법
 *   node scripts/sanitize-board-cache.mjs            # 변환
 *   node scripts/sanitize-board-cache.mjs --dry-run  # 확인만
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..');
const CACHE_DIR = path.join(REPO, 'guide', 'board-data');
const CONFIG_FILE = path.join(REPO, 'guide', 'member-config.js');

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const RANK_KEYS = ['researcher', 'junior', 'associate', 'principal', 'chief', 'master'];
const CHUNK = 50;
const DRY_RUN = process.argv.includes('--dry-run');

function readConfig() {
  const src = fs.readFileSync(CONFIG_FILE, 'utf8');
  const url = (src.match(/supabaseUrl:\s*'([^']+)'/) || [])[1];
  const key = (src.match(/supabaseAnonKey:\s*'([^']+)'/) || [])[1];
  if (!url || !key) throw new Error('guide/member-config.js 에서 Supabase URL/anon 키를 찾지 못했습니다.');
  return { url: url.replace(/\/+$/, ''), key };
}

const cfg = readConfig();

async function rest(pathAndQuery, init) {
  const res = await fetch(cfg.url + '/rest/v1/' + pathAndQuery, {
    ...init,
    headers: {
      apikey: cfg.key,
      Authorization: 'Bearer ' + cfg.key,
      'Content-Type': 'application/json',
      ...(init && init.headers)
    }
  });
  if (!res.ok) {
    /* 응답 본문에 이메일이 섞여 있을 수 있으므로 본문은 출력하지 않는다 */
    throw new Error('Supabase 응답 오류 ' + res.status + ' (' + pathAndQuery.split('?')[0] + ')');
  }
  return res.json();
}

function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

function walkJson(dir) {
  if (!fs.existsSync(dir)) return [];
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walkJson(full));
    else if (entry.name.endsWith('.json')) files.push(full);
  }
  return files.sort();
}

/* 문서 안에서 작성자 정보를 담은 객체들을 (테이블 후보와 함께) 모은다 */
function authorTargets(doc) {
  const out = [];
  const push = (obj, table) => {
    if (obj && typeof obj === 'object' && 'author_email' in obj) out.push({ obj, table });
  };
  if (Array.isArray(doc.posts)) doc.posts.forEach((p) => push(p, 'posts'));
  if (doc.post) {
    push(doc.post, 'posts');
    if (Array.isArray(doc.post.comments)) doc.post.comments.forEach((c) => push(c, 'comments'));
  }
  if (Array.isArray(doc.comments)) doc.comments.forEach((c) => push(c, 'comments'));
  return out;
}

function serialize(doc, original) {
  const pretty = /^\{\s*\n/.test(original);
  const body = pretty ? JSON.stringify(doc, null, 2) : JSON.stringify(doc);
  return body + (original.endsWith('\n') ? '\n' : '');
}

async function main() {
  const files = walkJson(CACHE_DIR);
  if (!files.length) throw new Error('guide/board-data 아래에 JSON 캐시가 없습니다.');

  const parsed = new Map();
  const targets = [];
  for (const file of files) {
    const original = fs.readFileSync(file, 'utf8');
    const doc = JSON.parse(original);
    parsed.set(file, { original, doc });
    for (const t of authorTargets(doc)) targets.push({ ...t, file });
  }

  if (!targets.length) {
    console.log('정리할 객체가 없습니다. (이메일 필드 0건, 파일 ' + files.length + '개 확인)');
    return;
  }

  /* 1) 글/댓글 id로 author_id 확정 */
  const idByTable = { posts: new Set(), comments: new Set() };
  for (const t of targets) {
    if (t.obj && t.obj.id) idByTable[t.table].add(String(t.obj.id));
    else throw new Error('작성자 정보가 있는 객체에 id가 없습니다: ' + path.relative(REPO, t.file));
  }

  const authorId = { posts: new Map(), comments: new Map() };
  for (const table of ['posts', 'comments']) {
    for (const ids of chunk([...idByTable[table]], CHUNK)) {
      if (!ids.length) continue;
      const rows = await rest(
        table + '?select=id,author_id&id=in.(' + ids.map((id) => '"' + id + '"').join(',') + ')'
      );
      for (const row of rows || []) {
        if (row && row.id) authorId[table].set(String(row.id), row.author_id || '');
      }
    }
  }

  /* 1-b) 글/댓글 행이 사라진 옛 캐시 항목은 같은 이메일로 남은 다른 행에서 작성자 UUID를 찾는다.
   *      (posts/comments 의 author_email 컬럼은 읽기 전용으로만 조회한다) */
  let unresolved = targets.filter((t) => !authorId[t.table].get(String(t.obj.id)));
  if (unresolved.length) {
    const byEmail = { posts: new Map(), comments: new Map() };
    for (const table of ['posts', 'comments']) {
      const emails = [...new Set(
        unresolved.filter((t) => t.table === table)
          .map((t) => String(t.obj.author_email || '').trim().toLowerCase())
          .filter(Boolean)
      )];
      for (const part of chunk(emails, CHUNK)) {
        if (!part.length) continue;
        const rows = await rest(
          table + '?select=author_email,author_id&author_email=in.(' + part.map((e) => '"' + e + '"').join(',') + ')'
        );
        for (const row of rows || []) {
          const email = String(row.author_email || '').trim().toLowerCase();
          if (email && row.author_id && !byEmail[table].has(email)) byEmail[table].set(email, row.author_id);
        }
      }
    }
    for (const t of unresolved) {
      const email = String(t.obj.author_email || '').trim().toLowerCase();
      const via = byEmail[t.table].get(email);
      if (via) authorId[t.table].set(String(t.obj.id), via);
    }
    unresolved = targets.filter((t) => !authorId[t.table].get(String(t.obj.id)));
  }

  if (unresolved.length) {
    const where = unresolved.map((t) => t.table + ':' + t.obj.id).join(', ');
    throw new Error(
      '작성자 UUID를 확정하지 못한 객체가 있어 중단합니다(' + unresolved.length + '건): ' + where +
        '\n  Supabase에서 해당 글/댓글 행이 사라졌거나 author_id가 비어 있을 수 있습니다.'
    );
  }

  /* 2) 이메일 → 등급 (rpc member_grades_for, 실패 시 등급은 빈 문자열) */
  const emails = [...new Set(targets.map((t) => String(t.obj.author_email || '').trim().toLowerCase()).filter(Boolean))];
  const gradeByEmail = new Map();
  let gradeLookupOk = true;
  for (const part of chunk(emails, CHUNK)) {
    try {
      const rows = await rest('rpc/member_grades_for', {
        method: 'POST',
        body: JSON.stringify({ emails: part })
      });
      for (const row of rows || []) {
        if (!row || !row.email) continue;
        const g = String(row.grade || '').trim().toLowerCase();
        gradeByEmail.set(String(row.email).trim().toLowerCase(), RANK_KEYS.includes(g) ? g : '');
      }
    } catch (err) {
      gradeLookupOk = false;
      console.warn('등급 조회 실패: ' + err.message + ' → 등급은 빈 문자열로 둡니다.');
    }
  }

  /* 3) 객체 변환: author_email 자리에 author_id, author_grade 를 넣는다 */
  let emailsRemoved = 0;
  let postsConverted = 0;
  let commentsConverted = 0;
  let idsFilled = 0;
  let gradesFilled = 0;
  let gradesMissing = 0;

  for (const t of targets) {
    const obj = t.obj;
    const email = String(obj.author_email || '').trim().toLowerCase();
    const uid = authorId[t.table].get(String(obj.id)) || '';
    const grade = email ? gradeByEmail.get(email) || '' : '';

    const next = {};
    for (const key of Object.keys(obj)) {
      if (key === 'author_email') {
        next.author_id = uid;
        next.author_grade = grade;
        continue;
      }
      next[key] = obj[key];
    }
    /* author_email 이 없던 자리(맨 끝)일 수는 없지만, 안전하게 */
    if (!('author_id' in next)) next.author_id = uid;
    if (!('author_grade' in next)) next.author_grade = grade;

    for (const key of Object.keys(obj)) delete obj[key];
    for (const key of Object.keys(next)) obj[key] = next[key];

    emailsRemoved += 1;
    if (t.table === 'posts') postsConverted += 1;
    else commentsConverted += 1;
    if (uid) idsFilled += 1;
    if (grade) gradesFilled += 1;
    else gradesMissing += 1;
  }

  /* 4) 직렬화 + 잔여 이메일 검사 */
  const rewritten = [];
  for (const [file, { original, doc }] of parsed) {
    const text = serialize(doc, original);
    if (/"author_email"\s*:/.test(text) || EMAIL_RE.test(text)) {
      throw new Error('변환 후에도 이메일 흔적이 남아 있습니다: ' + path.relative(REPO, file));
    }
    if (text !== original) rewritten.push({ file, text });
  }

  if (!DRY_RUN) {
    for (const { file, text } of rewritten) fs.writeFileSync(file, text, 'utf8');
  }

  console.log('--- 게시판 캐시 이메일 정리 ---');
  console.log('파일 확인: ' + files.length + '개 / 다시 쓴 파일: ' + rewritten.length + '개' + (DRY_RUN ? ' (dry-run, 쓰지 않음)' : ''));
  console.log('이메일 필드 제거: ' + emailsRemoved + '건 (글 ' + postsConverted + ', 댓글 ' + commentsConverted + ')');
  console.log('author_id 채움: ' + idsFilled + '건');
  console.log('author_grade 채움: ' + gradesFilled + '건' + (gradesMissing ? ' / 등급 미확인 ' + gradesMissing + '건(빈 문자열)' : ''));
  if (!gradeLookupOk) console.log('※ 등급 조회가 실패해 등급이 비어 있을 수 있습니다.');
}

main().catch((err) => {
  console.error('실패: ' + (err && err.message ? err.message : err));
  process.exit(1);
});
