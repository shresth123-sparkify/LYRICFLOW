<script lang="ts">
	let { label, value, onchange }: { label: string; value: string; onchange: (v: string) => void } = $props();
	const id = $props.id();

	function commit(raw: string) {
		const v = raw.trim();
		if (/^#[0-9a-f]{6}$/i.test(v)) onchange(v.toLowerCase());
	}
</script>

<div class="min-w-0">
	<label class="label" for={id}>{label}</label>
	<div class="flex items-center gap-1.5">
		<input type="color" {value} aria-label="{label} picker" oninput={(e) => onchange(e.currentTarget.value)} />
		<input {id} class="field !min-h-[1.9rem] !px-2 !py-0 font-mono text-[0.84rem] uppercase" {value} maxlength="7" spellcheck="false" onchange={(e) => commit(e.currentTarget.value)} />
	</div>
</div>
