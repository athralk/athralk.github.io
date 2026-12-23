# athralk.github.io

Personal portfolio. Plain HTML/CSS/JS, no build step — deploys automatically via GitHub Pages on push to `main`.

## Structure

- `index.html` — landing page (welcome, readme, contacts)
- `projects/index.html` — "My work" page
- `blog/index.html` — list of blog posts; each post has its own folder under `blog/`
- `llm-policy/index.html` — my llm policy
- `style.css` — styling for the landing, My work and Blogs pages
- `blog/blog95.css` — styling for the posts and the llm policy page
- `script.js` — taskbar clock

## Adding a project

Duplicate an `<article class="project-card">` block in `projects/index.html`.

## Adding a blog post

Copy an existing post folder under `blog/`, then add a `<li class="post-entry">` to `blog/index.html`.

## Local preview

Open `index.html` directly in a browser, or run a local server from this folder:

```
python -m http.server 8000
```

then visit `http://localhost:8000`.
