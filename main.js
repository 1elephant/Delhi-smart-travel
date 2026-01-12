const choice = document.querySelector('#zone');
const form = document.querySelector('.search_bar-container');
const posts = document.querySelectorAll('.post');

form.addEventListener('submit', (e) => {
  e.preventDefault(); // 🔥 STOP page reload

  const value = choice.value.trim().toLowerCase();

  posts.forEach(post => {
    const category = post.querySelector(
      ':scope .post_info .category_button'
    );

    if (!category) return;

    const categoryText = category.textContent.trim().toLowerCase();

    if (categoryText.includes(value)) {
      post.style.display = '';      // show (grid-safe)
    } else {
      post.style.display = 'none';  // hide
    }
  });
});
const filterButtons=document.querySelectorAll('.category_buttons .category_button');
filterButtons.forEach(b =>{
  b.addEventListener('click',e=>{
    e.preventDefault();
    const selectedCategory=b.innerText.trim();
    posts.forEach(post=>{
      const postCategory=post.querySelector('.post_info a').innerText.trim();
      if(!(postCategory===selectedCategory)){
        post.style.display='none';
      }
      else{
        post.style.display='grid';
      }
    })
  })
})
