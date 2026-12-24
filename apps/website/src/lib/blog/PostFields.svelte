<script lang="ts">
	export let title = '';
	export let summary = '';
	export let body = '';
	export let publish = false;
</script>

<label>
	Title
	<input name="title" required maxlength="100" value={title} />
</label>
<label>
	Summary
	<textarea name="summary" required maxlength="240" rows="2">{summary}</textarea>
</label>
<label>
	Post
	<textarea name="body" required maxlength="20000" rows="12">{body}</textarea>
</label>
<label class="checkbox">
	<input type="checkbox" name="publish" checked={publish} />
	Published
</label>
