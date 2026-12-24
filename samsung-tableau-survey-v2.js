(function () {
  // 1) 삼성 설문용 Google Apps Script 웹 앱 URL
  var GAS_URL = 'https://script.google.com/macros/s/AKfycbzD_gnDCHFkrjznxhwpZ5UcM14H7txKbfMBvpPm_YoHOZ73j5WQZa-Y1U3MvbxRUk_8Rw/exec';

  // 2) 별도 완료 페이지로 이동시키려면 URL을 입력하고, 같은 페이지 내 완료 카드를 쓰려면 빈 문자열('')로 두세요.
  var REDIRECT_URL = '';

  var form = document.getElementById('ssSurveyForm');
  if (!form) return;

  var q2Block = document.getElementById('ssQuestion2');
  var q2SubBlock = document.getElementById('ssQuestion2Sub');
  var errorBox = document.getElementById('ssFormError');
  var submitBtn = document.getElementById('ssSubmitBtn');
  var thanksCard = document.getElementById('ssThanksCard');
  var isSubmitting = false;

  function isValidEmail(val) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
  }

  function showError(msg, targetEl) {
    if (errorBox) {
      errorBox.textContent = msg;
      errorBox.classList.add('is-active');
    }
    if (targetEl && targetEl.scrollIntoView) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (targetEl.focus) targetEl.focus();
    }
  }

  function clearError() {
    if (errorBox) {
      errorBox.textContent = '';
      errorBox.classList.remove('is-active');
    }
  }

  // 조건부 문항(Q2, Q2-1) 표시 상태 동기화 및 비활성 항목 초기화
  function syncConditionalQuestions() {
    var q1Val = getRadioValue('q1_usage');
    var showQ2 = q1Val === '사용 중';

    if (q2Block) {
      q2Block.classList.toggle('is-visible', showQ2);
      if (!showQ2) {
        clearInputs(q2Block);
      }
    }

    var q2Val = getRadioValue('q2_level');
    var showQ2Sub = showQ2 && q2Val === '잘 활용하지 않음';

    if (q2SubBlock) {
      q2SubBlock.classList.toggle('is-visible', showQ2Sub);
      if (!showQ2Sub) {
        clearInputs(q2SubBlock);
      }
    }
  }

  function clearInputs(container) {
    var inputs = container.querySelectorAll('input');
    for (var i = 0; i < inputs.length; i++) {
      if (inputs[i].type === 'checkbox' || inputs[i].type === 'radio') {
        inputs[i].checked = false;
      } else {
        inputs[i].value = '';
      }
    }
  }

  // '기타' 텍스트 입력 시 체크박스/라디오 자동 선택
  form.addEventListener('input', function (e) {
    clearError();
    if (e.target && e.target.classList.contains('ss-survey-other-input')) {
      var label = e.target.closest('label');
      var control = label ? label.querySelector('input[type="checkbox"], input[type="radio"]') : null;
      if (control && e.target.value.trim() !== '') {
        control.checked = true;
        handleExclusiveCheckbox(control);
      }
    }
  });

  // 상호 배타 체크박스 처리 (Q4 '미사용', Q7 '현재 별도 지원 필요 없음')
  function handleExclusiveCheckbox(target) {
    if (!target || target.type !== 'checkbox' || !target.checked) return;
    var group = form.querySelectorAll('input[name="' + target.name + '"]');
    var isExclusive = target.getAttribute('data-exclusive') === 'true';

    for (var i = 0; i < group.length; i++) {
      var item = group[i];
      if (item === target) continue;
      if (isExclusive) {
        item.checked = false;
      } else if (item.getAttribute('data-exclusive') === 'true') {
        item.checked = false;
      }
    }
  }

  form.addEventListener('change', function (e) {
    clearError();
    if (e.target.name === 'q1_usage' || e.target.name === 'q2_level') {
      syncConditionalQuestions();
    }
    if (e.target.type === 'checkbox') {
      handleExclusiveCheckbox(e.target);
    }
  });

  function getRadioValue(name, otherInputName) {
    var selected = form.querySelector('input[name="' + name + '"]:checked');
    if (!selected) return '';
    if (selected.value === '기타' && otherInputName) {
      var otherEl = form.querySelector('input[name="' + otherInputName + '"]');
      var otherText = otherEl ? otherEl.value.trim() : '';
      return otherText ? '기타(' + otherText + ')' : '기타';
    }
    return selected.value;
  }

  function getCheckedValues(name, otherInputName) {
    var checked = Array.prototype.slice.call(
      form.querySelectorAll('input[name="' + name + '"]:checked')
    );
    return checked
      .map(function (el) {
        if (el.value === '기타' && otherInputName) {
          var otherEl = form.querySelector('input[name="' + otherInputName + '"]');
          var otherText = otherEl ? otherEl.value.trim() : '';
          return otherText ? '기타(' + otherText + ')' : '기타';
        }