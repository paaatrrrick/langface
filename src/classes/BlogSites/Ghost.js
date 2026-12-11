const fetch = require("node-fetch");
const jwt = require("jsonwebtoken");
const AbstractBlog = require("./AbstractBlog");

// Publishes to a Ghost site through the Ghost Admin API.
// blogID is the site's URL (e.g. https://myblog.ghost.io) and jwt is an
// Admin API key ("<id>:<secret>") from Ghost Admin > Settings > Integrations.
class Ghost extends AbstractBlog {
  constructor(outline, jwt, blogID, sendData, loops, summaries, currentIteration, draft, postMongoID, demo, businessData, version, includeAIImages) {
    super(outline, jwt, blogID, sendData, loops, summaries, currentIteration, draft, postMongoID, demo, businessData, version, includeAIImages);
  }

  adminUrl = (path) => `${String(this.blogID).replace(/\/+$/, "")}/ghost/api/admin${path}`;

  // Ghost wants a short-lived token signed with the key's hex secret.
  adminToken = () => {
    const [id, secret] = String(this.jwt || "").split(":");
    if (!id || !secret) throw new Error(`Error creating your post: the Ghost Admin API key should look like "id:secret"`);
    return jwt.sign({}, Buffer.from(secret, "hex"), {
      keyid: id,
      algorithm: "HS256",
      expiresIn: "5m",
      audience: "/admin/",
    });
  };

  headers = () => ({
    Authorization: `Ghost ${this.adminToken()}`,
    "Content-Type": "application/json",
    "Accept-Version": "v5.0",
  });

  postApi = async (post) => {
    const response = await fetch(this.adminUrl("/posts/?source=html"), {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        posts: [{
          title: this.outline.blogTitle,
          html: post,
          status: this.draft ? "draft" : "published",
        }],
      }),
    });
    if (!response.ok) {
      const error = await response.text();
      console.log('error posting to ghost');
      console.log(error);
      throw new Error(`Error creating your post: we failed to post to Ghost`);
    }
    const result = await response.json();
    const created = result?.posts?.[0];
    return {url: created?.url, postID: created?.id};
  };

  // Ghost rejects edits without the post's current updated_at, so read it first.
  updateParentApi = async (parentID, newHTML, parentTitle) => {
    const current = await fetch(this.adminUrl(`/posts/${parentID}/`), {headers: this.headers()});
    if (!current.ok) {
      const error = await current.text();
      console.log('error reading ghost post');
      console.log(error);
      throw new Error(`Error updating your post: we failed to read it from Ghost`);
    }
    const updatedAt = (await current.json())?.posts?.[0]?.updated_at;
    const res = await fetch(this.adminUrl(`/posts/${parentID}/?source=html`), {
      method: "PUT",
      headers: this.headers(),
      body: JSON.stringify({posts: [{html: newHTML, updated_at: updatedAt}]}),
    });
    if (!res.ok) {
      const error = await res.text();
      console.log('error updating ghost');
      console.log(error);
      throw new Error(`Error updating your post: we failed to update Ghost`);
    }
  };
}


module.exports = Ghost;
