const answers={hours:'Our example clinic is open Monday to Friday, 9 am–5 pm.',booking:'Please contact the example clinic’s front desk to arrange a suitable appointment.'};
document.querySelectorAll('[data-answer]').forEach(button=>button.addEventListener('click',()=>{document.querySelector('#answer').textContent=answers[button.dataset.answer];}));
