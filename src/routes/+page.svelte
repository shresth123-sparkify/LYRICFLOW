<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import Dropzone from '#lib/components/Dropzone.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import Wordmark from '#lib/components/Wordmark.svelte';
	import { isAudioFile } from '#lib/audio/decode';
	import { db } from '#lib/db';
	import { findPreset } from '#lib/engine/presets';
	import { applyTemplate, findTemplate, TEMPLATES } from '#lib/templates';
	import { createProject, normaliseProject, parseProjectFile, serialiseProject } from '#lib/project';
	import { studio } from '#lib/stores/studio.svelte';
	import { errorMessage, toasts } from '#lib/stores/toasts.svelte';
	import type { Project } from '#lib/types';
	import { downloadText, formatTime, guessSongMeta, slug, timeAgo, uid } from '#lib/utils/format';
	import { reveal } from '#lib/utils/motion';

	let projects = $state<Project[]>([]);
	let loaded = $state(false);
	let creating = $state(false);
	/** Preset whose look a new project starts with. */
	let look = $state(TEMPLATES[0].id);
	let doomed = $state<Project | null>(null);

	onMount(async () => {
		try {
			projects = await db.listProjects();
		} catch (err) {
			toasts.error(`Could not read saved projects: ${errorMessage(err)}`);
		}
		loaded = true;
	});

	/** Creates a project and opens the studio; a dropped song is imported on the way in. */
	async function start(file?: File) {
		if (creating) return;
		if (file && !isAudioFile(file)) return toasts.error('Start with an audio file: MP3, WAV, FLAC, M4A or OGG.');
		creating = true;
		try {
			const project = createProject(file ? guessSongMeta(file.name).title : '');
			applyTemplate(project, findTemplate(look));
			await db.putProject(project);
			await studio.open(project.id);
			if (file) void studio.importAudio(file);
			await goto(`/project/${project.id}`);
		} catch (err) {
			toasts.error(`Could not create the project: ${errorMessage(err)}`);
		} finally {
			creating = false;
		}
	}

	let busy = $state('');
	let importInput = $state<HTMLInputElement>();

	/** Copies a project with its song, background and fonts. */
	async function duplicate(source: Project) {
		if (busy) return;
		busy = source.id;
		try {
			const copy = normaliseProject(structuredClone($state.snapshot(source)) as Project);
			const now = Date.now();
			copy.id = uid();
			copy.name = `${source.name} copy`.slice(0, 120);
			copy.createdAt = copy.updatedAt = now;
			// every media blob gets its own record, so deleting one project never breaks the other
			const ids = new Map<string, string>();
			for (const asset of await db.assetsOf(source.id)) {
				const id = uid();
				ids.set(asset.id, id);
				await db.putAsset({ ...asset, id, projectId: copy.id });
			}
			const relink = <T extends { id: string }>(ref: T | null): T | null => (ref && ids.has(ref.id) ? { ...ref, id: ids.get(ref.id)! } : null);
			copy.audio = relink(copy.audio);
			copy.background = relink(copy.background);
			copy.fonts = copy.fonts.map((f) => relink(f)).filter((f) => f !== null);
			await db.putProject(copy);
			projects = [copy, ...projects];
			toasts.success(`Duplicated as "${copy.name}".`);
		} catch (err) {
			toasts.error(`Could not duplicate the project: ${errorMessage(err)}`);
		} finally {
			busy = '';
		}
	}

	/** Saves the editable project data as a file. Media is not included. */
	function exportProject(project: Project) {
		downloadText(`${slug(project.name) || 'project'}.lyricflow.json`, serialiseProject($state.snapshot(project) as Project));
		toasts.push('Project file saved. It holds lyrics, timing, style and animation; the song and background are imported again after loading it.');
	}

	async function importProject(e: Event & { currentTarget: HTMLInputElement }) {
		const file = e.currentTarget.files?.[0];
		e.currentTarget.value = '';
		if (!file) return;
		if (file.size > 20_000_000) return toasts.error('That file is too large to be a project file (limit 20 MB).');
		try {
			const project = parseProjectFile(await file.text());
			await db.putProject(project);
			await goto(`/project/${project.id}`);
			toasts.push('Project imported. Import its song (and background) again on the Media step; lyric timing is kept.');
		} catch (err) {
			toasts.error(`Could not import: ${errorMessage(err)}`);
		}
	}

	async function remove() {
		const target = doomed;
		doomed = null;
		if (!target) return;
		try {
			await db.deleteProject(target.id);
			projects = projects.filter((p) => p.id !== target.id);
			toasts.push('Project deleted.');
		} catch (err) {
			toasts.error(`Could not delete the project: ${errorMessage(err)}`);
		}
	}

	const STEPS = [
		['Song', 'MP3, WAV or FLAC'],
		['Background', 'An image or a video'],
		['Lyrics', 'Paste, import or transcribe'],
		['Sync', 'Tap along to the song'],
		['Style', 'Presets and typography'],
		['Export', 'MP4 or WebM']
	];
</script>

<div class="page">
	<header class="flex h-12 items-center justify-between border-b border-line px-5">
		<Wordmark />
		<a href="/settings" class="btn btn-ghost btn-sm no-underline"><Icon name="settings" size={14} />Settings</a>
	</header>

	<div class="page-inner !max-w-[60rem]">
		<div use:reveal>
			<p class="eyebrow m-0">Lyric video engine</p>
			<h1 class="mt-3 text-[2.4rem] leading-[1.08] tracking-[-0.03em]">
				A song, a picture,<br />and words that <span class="bg-gradient-to-r from-accent to-accent-2 bg-clip-text text-transparent">move in time</span>.
			</h1>
			<p class="mt-3 max-w-[38rem] text-[1.05rem] text-dim">
				Import a track, time the lyrics to it and render an animated lyric video. Everything runs in this browser; your files stay on this device.
			</p>
		</div>

		<div class="mt-7" use:reveal={{ delay: 0.06 }}>
			<Dropzone accept="audio/*,.mp3,.wav,.flac,.m4a,.aac,.ogg,.opus" label="Start a new video from a song" disabled={creating} onfile={(f) => void start(f)}>
				<span class="text-accent"><Icon name="music" size={26} /></span>
				<span class="text-[1.1rem] font-semibold">{creating ? 'Creating project…' : 'Drop a song to start a new video'}</span>
				<span class="text-[0.88rem] text-faint">MP3, WAV, FLAC, M4A or OGG · or click to choose a file</span>
			</Dropzone>
			<div class="mt-2 flex flex-wrap items-center gap-1.5">
				<span class="eyebrow mr-1">Template</span>
				{#each TEMPLATES as template (template.id)}
					<button class="chip {look === template.id ? '!border-accent !bg-accent-soft !text-fg' : ''}" aria-pressed={look === template.id} title={template.description} onclick={() => (look = template.id)}>
						{template.name}{#if template.output?.aspect}<span class="ml-1 font-mono text-[0.7rem] text-faint">{template.output.aspect}</span>{/if}
					</button>
				{/each}
				<button class="btn btn-ghost btn-sm ml-auto" onclick={() => void start()} disabled={creating}><Icon name="plus" size={13} />Start without a song</button>
			</div>
		</div>

		<ol class="m-0 mt-6 grid list-none grid-cols-2 gap-px overflow-hidden rounded-[3px] border border-line bg-line p-0 sm:grid-cols-3 md:grid-cols-6" use:reveal={{ delay: 0.1 }}>
			{#each STEPS as [name, text], i (name)}
				<li class="bg-panel p-3">
					<span class="font-mono text-[0.72rem] text-accent">{String(i + 1).padStart(2, '0')}</span>
					<span class="mt-0.5 block text-[0.95rem] font-medium">{name}</span>
					<span class="block text-[0.8rem] leading-snug text-faint">{text}</span>
				</li>
			{/each}
		</ol>

		<section class="mt-10" use:reveal={{ delay: 0.14 }}>
			<div class="flex items-center justify-between gap-2">
				<h2 class="eyebrow">Projects</h2>
				<input bind:this={importInput} type="file" class="hidden" accept=".json,application/json" onchange={(e) => void importProject(e)} />
				<button class="btn btn-ghost btn-sm" onclick={() => importInput?.click()} title="Open a .lyricflow.json project file"><Icon name="upload" size={13} />Import project file</button>
			</div>
			{#if !loaded}
				<p class="mt-3 text-faint">Loading…</p>
			{:else if !projects.length}
				<p class="mt-3 text-[0.95rem] text-faint">No projects yet. Videos you start are saved here automatically.</p>
			{:else}
				<ul class="surface m-0 mt-2.5 list-none p-0">
					{#each projects as project (project.id)}
						<li class="row-item flex items-center last:border-0">
							<a href="/project/{project.id}" class="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-fg no-underline">
								{#if project.thumb}
									<img src={project.thumb} alt="" class="h-10 w-[4.4rem] shrink-0 rounded-[2px] border border-line bg-black object-contain" />
								{:else}
									<span class="flex h-10 w-[4.4rem] shrink-0 items-center justify-center rounded-[2px] border border-line bg-accent-soft text-accent"><Icon name="film" size={15} /></span>
								{/if}
								<span class="min-w-0 flex-1">
									<span class="block truncate text-[0.98rem] font-medium">{project.name}</span>
									<span class="block truncate font-mono text-[0.76rem] text-faint">
										{project.audio ? formatTime(project.duration, 0) : 'no song'} · {project.lines.length} line{project.lines.length === 1 ? '' : 's'} · {project.style.presetId.startsWith('custom-') ? 'Custom animation' : findPreset(project.style.presetId).name}
									</span>
								</span>
								<span class="shrink-0 font-mono text-[0.74rem] text-faint max-sm:hidden">{timeAgo(project.updatedAt)}</span>
							</a>
							<button class="btn btn-ghost btn-icon btn-sm" onclick={() => void duplicate(project)} disabled={busy !== ''} aria-label="Duplicate {project.name}" title="Duplicate with its media"><Icon name="copy" size={14} /></button>
							<button class="btn btn-ghost btn-icon btn-sm" onclick={() => exportProject(project)} aria-label="Export {project.name} as a file" title="Save as a project file (no media)"><Icon name="download" size={14} /></button>
							<button class="btn btn-ghost btn-icon btn-sm btn-danger mr-2" onclick={() => (doomed = project)} aria-label="Delete {project.name}"><Icon name="trash" size={14} /></button>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	</div>
</div>

<Modal open={doomed !== null} title="Delete project?" onclose={() => (doomed = null)}>
	<p class="m-0 text-[0.95rem]">
		<strong>{doomed?.name}</strong> and its imported song and background will be removed from this device. This cannot be undone.
	</p>
	{#snippet footer()}
		<button class="btn" onclick={() => (doomed = null)}>Cancel</button>
		<button class="btn btn-danger !border-danger !text-danger" onclick={() => void remove()}>Delete</button>
	{/snippet}
</Modal>
