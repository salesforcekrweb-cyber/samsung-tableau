(function () {
  // 1) 새로 배포한 삼성 설문용 Google Apps Script 웹 앱 URL을 입력하세요.
  var GAS_URL = 'YOUR_SAMSUNG_GOOGLE_SCRIPT_WEB_APP_URL';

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
        return el.value;
      })
      .join(', ');
  }

  // 필수 항목 검증
  function validateForm() {
    var userInfoSection = document.getElementById('ssUserInfoSection');
    if (userInfoSection) {
      var nameEl = document.getElementById('ssUserName');
      var deptEl = document.getElementById('ssUserDept');
      var emailEl = document.getElementById('ssUserEmail');
      var phoneEl = document.getElementById('ssUserPhone');

      if (!nameEl.value.trim()) {
        showError('성함을 입력해 주세요.', nameEl);
        return false;
      }
      if (!deptEl.value.trim()) {
        showError('부서를 입력해 주세요.', deptEl);
        return false;
      }
      if (!getRadioValue('user_division')) {
        showError('소속(DX / DS / 기타)을 선택해 주세요.', userInfoSection);
        return false;
      }
      if (!isValidEmail(emailEl.value.trim())) {
        showError('유효한 이메일 주소를 입력해 주세요.', emailEl);
        return false;
      }
      if (phoneEl.value.replace(/[^0-9]/g, '').length < 10) {
        showError('상품권 수령을 위한 핸드폰번호를 정확히 입력해 주세요.', phoneEl);
        return false;
      }
    }

    var q1 = getRadioValue('q1_usage');
    if (!q1) {
      showError('Q1 문항에 응답해 주세요.', form.querySelector('[data-question="Q1"]'));
      return false;
    }

    if (q1 === '사용 중') {
      var q2 = getRadioValue('q2_level');
      if (!q2) {
        showError('Q2 문항에 응답해 주세요.', q2Block);
        return false;
      }
      if (q2 === '잘 활용하지 않음' && !getCheckedValues('q2_sub_reason[]')) {
        showError('Q2-1(활용이 제한적인 이유)을 하나 이상 선택해 주세요.', q2SubBlock);
        return false;
      }
    }

    if (!getCheckedValues('q3_pain_points[]')) {
      showError('Q3 문항을 하나 이상 선택해 주세요.', form.querySelector('[data-question="Q3"]'));
      return false;
    }
    if (!getCheckedValues('q4_llm_tools[]')) {
      showError('Q4 문항을 하나 이상 선택해 주세요.', form.querySelector('[data-question="Q4"]'));
      return false;
    }
    if (!getRadioValue('q5_data_scope')) {
      showError('Q5 문항에 응답해 주세요.', form.querySelector('[data-question="Q5"]'));
      return false;
    }
    if (!getRadioValue('q6_token_mgmt')) {
      showError('Q6 문항에 응답해 주세요.', form.querySelector('[data-question="Q6"]'));
      return false;
    }
    if (!getCheckedValues('q7_support[]')) {
      showError('Q7 문항을 하나 이상 선택해 주세요.', form.querySelector('[data-question="Q7"]'));
      return false;
    }

    var consentEl = document.getElementById('ssPrivacyConsent');
    if (consentEl && !consentEl.checked) {
      showError('개인정보 수집·이용에 동의해 주세요.', consentEl.closest('.ss-consent-box'));
      return false;
    }

    return true;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (isSubmitting) return;
    if (!validateForm()) return;

    isSubmitting = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = '제출 중입니다...';
    }

    var nameEl = document.getElementById('ssUserName');
    var deptEl = document.getElementById('ssUserDept');
    var emailEl = document.getElementById('ssUserEmail');
    var phoneEl = document.getElementById('ssUserPhone');

    var payload = {
      name: nameEl ? nameEl.value.trim() : '',
      division: getRadioValue('user_division', 'user_division_other'),
      department: deptEl ? deptEl.value.trim() : '',
      email: emailEl ? emailEl.value.trim() : '',
      phone: phoneEl ? phoneEl.value.trim() : '',
      q1: getRadioValue('q1_usage'),
      q2: getRadioValue('q2_level'),
      q2_sub: getCheckedValues('q2_sub_reason[]', 'q2_sub_reason_other'),
      q3: getCheckedValues('q3_pain_points[]', 'q3_pain_points_other'),
      q4: getCheckedValues('q4_llm_tools[]', 'q4_llm_tools_other'),
      q5: getRadioValue('q5_data_scope'),
      q6: getRadioValue('q6_token_mgmt', 'q6_token_mgmt_other'),
      q7: getCheckedValues('q7_support[]')
    };

    fetch(GAS_URL, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    })
      .then(function () {
        if (REDIRECT_URL) {
          window.location.href = REDIRECT_URL;
          return;
        }
        form.hidden = true;
        if (thanksCard) {
          thanksCard.hidden = false;
          thanksCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      })
      .catch(function () {
        isSubmitting = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = '설문 제출하기';
        }
        showError('일시적인 네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
      });
  });

  syncConditionalQuestions();
})();