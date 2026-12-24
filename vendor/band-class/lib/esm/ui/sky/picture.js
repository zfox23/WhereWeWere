/**
 * Band Class — the Search Constellation drawn with WebGL: tens of thousands
 * of stars, and the clouds they're in, sixty times a second.
 */
import { rng } from '../pixel';
import { BACK_FS, CLOUD_FS, CLOUD_VS, FLAT_VS, GRAIN_FS, LINE_FS, LINE_VS, NIGHT_FS, PAINTED, STAR_FS, STAR_VS, TABLE } from './shaders';
export const PER_STAR = 8;
const DAY = 86_400_000;
const GRAIN = 512;
export class SkyPicture {
    gl;
    night;
    grain;
    back;
    cloud;
    line;
    star;
    quad;
    starData;
    foundData;
    lineData;
    table;
    nightTex;
    grainTex;
    most;
    field = { n: 0, data: new Float32Array(0), epoch: 0 };
    clouds = [];
    /** Null where there's no WebGL. */
    static on(canvas) {
        try {
            const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
            return gl && !gl.isContextLost() ? new SkyPicture(gl) : null;
        }
        catch (err) {
            console.warn('Band Class: the sky can’t be drawn here:', err);
            return null;
        }
    }
    constructor(gl) {
        this.gl = gl;
        this.night = this.program(FLAT_VS, NIGHT_FS, ['a_at']);
        this.grain = this.program(FLAT_VS, GRAIN_FS, ['a_at']);
        this.back = this.program(FLAT_VS, BACK_FS, ['a_at']);
        this.cloud = this.program(CLOUD_VS, CLOUD_FS, ['a_at']);
        this.line = this.program(LINE_VS, LINE_FS, ['a_from', 'a_to', 'a_end']);
        this.star = this.program(STAR_VS, STAR_FS, ['a_at', 'a_colour', 'a_star', 'a_found']);
        this.quad = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        this.starData = gl.createBuffer();
        this.foundData = gl.createBuffer();
        this.lineData = gl.createBuffer();
        this.most = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)?.[1] ?? 64;
        // The night and the grain: painted once, from a table of random numbers.
        const r = rng(20);
        this.table = this.texture(gl.REPEAT, gl.NEAREST, TABLE, TABLE, Uint8Array.from({ length: TABLE * TABLE * 4 }, () => Math.floor(r() * 256)));
        const big = Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048);
        this.nightTex = this.painted(this.night, big, Math.round((big * PAINTED[3]) / PAINTED[2]), gl.CLAMP_TO_EDGE);
        this.grainTex = this.painted(this.grain, GRAIN, GRAIN, gl.REPEAT);
    }
    program(vs, fs, attributes) {
        const { gl } = this;
        const is = gl.createProgram();
        for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
            const s = gl.createShader(type);
            gl.shaderSource(s, source);
            gl.compileShader(s);
            if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost())
                throw new Error(gl.getShaderInfoLog(s) ?? 'a shader');
            gl.attachShader(is, s);
        }
        attributes.forEach((name, i) => gl.bindAttribLocation(is, i, name));
        gl.linkProgram(is);
        if (!gl.getProgramParameter(is, gl.LINK_STATUS) && !gl.isContextLost())
            throw new Error(gl.getProgramInfoLog(is) ?? 'a program');
        const known = new Map();
        return {
            is,
            at: (name) => {
                if (!known.has(name))
                    known.set(name, gl.getUniformLocation(is, name));
                return known.get(name);
            },
        };
    }
    texture(wrap, filter, w, h, data) {
        const { gl } = this;
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
        for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
            gl.texParameteri(gl.TEXTURE_2D, side, wrap);
        for (const way of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
            gl.texParameteri(gl.TEXTURE_2D, way, filter);
        return tex;
    }
    painted(p, w, h, wrap) {
        const { gl } = this;
        const tex = this.texture(wrap, gl.LINEAR, w, h, null);
        const frame = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        gl.viewport(0, 0, w, h);
        gl.disable(gl.BLEND);
        gl.useProgram(p.is);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.table);
        gl.uniform1i(p.at('u_table'), 0);
        gl.uniform4f(p.at('u_part'), ...PAINTED);
        this.square();
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(frame);
        return tex;
    }
    /** Point the program's attributes at a buffer: [how many numbers, from which]. */
    feed(buffer, per, parts, first = 0) {
        const { gl } = this;
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        parts.forEach(([size, from], i) => {
            gl.enableVertexAttribArray(first + i);
            gl.vertexAttribPointer(first + i, size, gl.FLOAT, false, per * 4, from * 4);
        });
    }
    only(n) {
        for (let i = n; i < 4; i++)
            this.gl.disableVertexAttribArray(i);
    }
    square() {
        this.feed(this.quad, 2, [[2, 0]]);
        this.only(1);
        this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4);
    }
    setStars(field) {
        const { gl } = this;
        this.field = field;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.starData);
        gl.bufferData(gl.ARRAY_BUFFER, field.data, gl.STATIC_DRAW);
        this.setFound(null);
    }
    /** 1 for each star that's asked for. */
    setFound(found) {
        const { gl } = this;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.foundData);
        gl.bufferData(gl.ARRAY_BUFFER, found ?? new Float32Array(this.field.n), gl.DYNAMIC_DRAW);
    }
    setClouds(clouds) {
        const { gl } = this;
        const data = [];
        this.clouds = clouds.map((c) => {
            const first = data.length / 6;
            for (let i = 0; i + 3 < c.lines.length; i += 4) {
                const ends = c.lines.slice(i, i + 4);
                for (const [end, side] of [[0, -1], [0, 1], [1, -1], [1, -1], [0, 1], [1, 1]])
                    data.push(...ends, end, side);
            }
            return { ...c, first, count: data.length / 6 - first };
        });
        gl.bindBuffer(gl.ARRAY_BUFFER, this.lineData);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    }
    draw(s) {
        const { gl } = this;
        const { width, height } = gl.canvas;
        const dpr = width / s.box.w;
        const camera = (p) => {
            gl.useProgram(p.is);
            gl.uniform3f(p.at('u_cam'), s.cam.x, s.cam.y, s.cam.z);
            gl.uniform2f(p.at('u_box'), s.box.w, s.box.h);
        };
        gl.viewport(0, 0, width, height);
        gl.disable(gl.BLEND);
        camera(this.back);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.nightTex);
        gl.uniform1i(this.back.at('u_night'), 0);
        gl.uniform4f(this.back.at('u_part'), ...PAINTED);
        gl.uniform1f(this.back.at('u_sunk'), s.sunk);
        gl.uniform3f(this.back.at('u_planet'), s.planet.x, s.planet.y, s.planet.r);
        this.square();
        // Light on light, from here on.
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        if (this.clouds.length) {
            camera(this.cloud);
            gl.bindTexture(gl.TEXTURE_2D, this.grainTex);
            gl.uniform1i(this.cloud.at('u_grain'), 0);
            this.clouds.forEach((c, i) => {
                const glow = s.glow[i] ?? 0;
                if (glow < 0.004)
                    return;
                gl.uniform4f(this.cloud.at('u_group'), c.x, c.y, c.r, c.flat);
                gl.uniform2f(this.cloud.at('u_lean'), Math.cos(c.tilt), Math.sin(c.tilt));
                gl.uniform3f(this.cloud.at('u_colour'), c.colour[0] / 255, c.colour[1] / 255, c.colour[2] / 255);
                gl.uniform4f(this.cloud.at('u_cut'), (i * 0.37) % 1, (i * 0.61) % 1, glow, s.clock);
                this.square();
            });
            camera(this.line);
            gl.uniform1f(this.line.at('u_thick'), Math.max(1.1, 1.6 / dpr));
            this.feed(this.lineData, 6, [[2, 0], [2, 2], [2, 4]]);
            this.only(3);
            this.clouds.forEach((c, i) => {
                const a = s.lines[i] ?? 0;
                if (!c.count || a < 0.01)
                    return;
                gl.uniform4f(this.line.at('u_ink'), 0.35 + c.colour[0] / 400, 0.35 + c.colour[1] / 400, 0.35 + c.colour[2] / 400, a);
                gl.drawArrays(gl.TRIANGLES, c.first, c.count);
            });
        }
        if (!this.field.n)
            return;
        camera(this.star);
        const day = (ms) => (ms - this.field.epoch) / DAY;
        gl.uniform3f(this.star.at('u_when'), day(s.from), day(s.to), Math.max(0.04, ((s.to - s.from) / DAY) * 0.015));
        gl.uniform4f(this.star.at('u_look'), dpr, s.close, s.clock, s.asked ? 1 : 0);
        gl.uniform1f(this.star.at('u_most'), this.most);
        gl.uniform1f(this.star.at('u_few'), 1 + 0.9 * Math.max(0, Math.min(1, 1 - Math.log10(Math.max(1, s.lit) / 60) / 2.2)));
        this.feed(this.starData, PER_STAR, [[2, 0], [3, 2], [3, 5]]);
        this.feed(this.foundData, 1, [[1, 0]], 3);
        gl.drawArrays(gl.POINTS, 0, this.field.n);
    }
}
