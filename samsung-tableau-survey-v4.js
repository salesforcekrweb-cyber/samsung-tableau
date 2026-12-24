(function () {
  var GAS_URL = 'https://script.google.com/macros/s/AKfycbzD_gnDCHFkrjznxhwpZ5UcM14H7txKbfMBvpPm_YoHOZ73j5WQZa-Y1U3MvbxRUk_8Rw/exec';

  // 차단할 개인용 무료 이메일 도메인 목록 (업무용 이메일만 허용)
  var PERSONAL_EMAIL_DOMAINS = [
    'gmail.com', 'googlemail.com',
    'naver.com', 'daum.net', 'hanmail.net', 'kakao.com', 'nate.com',
    'yahoo.com', 'yahoo.co.kr',
    'hotmail.com', 'outlook.com', 'outlook.kr', 'live.com', 'msn.com',
    'icloud.com', 'me.com', 'mac.com',
    'proton.me', 'protonmail.com', 'aol.com',
    'paran.com', 'empas.com', 'dreamwiz.com', 'korea.com'
  ];

  // 특정 도메인만 허용하려면 예: ['samsung.com', 'salesforce.com'] 처럼 입력 (비워두면 개인 메일만 차단)
  var ALLOWED_DOMAINS_ONLY = [];

  var formContainer = document.getElementById('ssSurveyForm');
  if (!formContainer) return;

  var q2Block = document.getElementById('ssQuestion2');
  var q2SubBlock = document.getElementById('ssQuestion2Sub');
  var errorBox = document.getElementById('ssFormError');
  var normalGuide = document.getElementById('ssNormalStepGuide');
  var fallbackBox = document.getElementById('ssFallbackEmailBox');
  var fallbackInput = document.getElementById('ssFallbackEmailInput');

  var isSent = false;
  var lastSentSignature = '';
  var offerClicked = false;
  var isKnownVisitorMode = false;

  var capturedLead = {
    lastName: '',
    firstName: '',
    department: '',
    email: '',
    phone: ''
  };

  function isValidEmail(val) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
  }

  function isPersonalOrDisallowedEmail(val) {
    if (!isValidEmail(val)) return false;
    var domain = val.split('@')[1].toLowerCase();

    if (ALLOWED_DOMAINS_ONLY.length > 0) {
      return ALLOWED_DOMAINS_ONLY.indexOf(domain) === -1;
    }
    return PERSONAL_EMAIL_DOMAINS.indexOf(domain) !== -1;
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
    if (fallbackInput) {
      fallbackInput.classList.remove('is-invalid');
    }
  }

  // 1) 하단 sf-offer 웹폼에 입력되는 개인정보 실시간 캡처
  function captureFromOfferEvent(e) {
    var path = e.composedPath ? e.composedPath() : [e.target];
    var el = path[0];
    if (!el || el.tagName !== 'INPUT') return;
    if (formContainer.contains(el)) return;

    var val = (el.value || '').trim();
    var meta = (
      (el.type || '') + ' ' +
      (el.name || '') + ' ' +
      (el.id || '') + ' ' +
      (el.placeholder || '') + ' ' +
      (el.getAttribute('aria-label') || '')
    ).toLowerCase();

    if (meta.indexOf('email') !== -1 || meta.indexOf('이메일') !== -1 || isValidEmail(val)) {
      capturedLead.email = val;
      if (isValidEmail(val) && !isPersonalOrDisallowedEmail(val)) {
        clearError();
      }
    } else if (meta.indexOf('lastname') !== -1 || el.name === 'lastName') {
      capturedLead.lastName = val;
    } else if (meta.indexOf('firstname') !== -1 || el.name === 'firstName') {
      capturedLead.firstName = val;
    } else if (meta.indexOf('department') !== -1 || meta.indexOf('부서') !== -1) {
      capturedLead.department = val;
    } else if (meta.indexOf('phone') !== -1 || meta.indexOf('tel') !== -1 || meta.indexOf('전화') !== -1) {
      capturedLead.phone = val;
    }
  }

  document.addEventListener('input', captureFromOfferEvent, true);
  document.addEventListener('change', captureFromOfferEvent, true);

  // 2) sf-offer 내부 입력창 존재 여부 및 이메일 탐색
  function hasVisibleInputsInOffer(root) {
    if (!root || !root.querySelectorAll) return false;
    var inputs = root.querySelectorAll('input, select');
    for (var i = 0; i < inputs.length; i++) {
      var type = (inputs[i].type || '').toLowerCase();
      if (type !== 'hidden' && type !== 'submit' && type !== 'checkbox' && type !== 'button') {
        return true;
      }
    }
    var all = root.querySelectorAll('*');
    for (var j = 0; j < all.length; j++) {
      if (all[j].shadowRoot && hasVisibleInputsInOffer(all[j].shadowRoot)) {
        return true;
      }
    }
    return false;
  }

  function findEmailDeep(root) {
    if (!root || !root.querySelectorAll) return '';
    var inputs = root.querySelectorAll('input');
    for (var i = 0; i < inputs.length; i++) {
      var val = (inputs[i].value || '').trim();
      if (isValidEmail(val)) return val;
    }
    var all = root.querySelectorAll('*');
    for (var j = 0; j < all.length; j++) {
      if (all[j].shadowRoot) {
        var found = findEmailDeep(all[j].shadowRoot);
        if (found) return found;
      }
    }
    return '';
  }

  // 3) sf-offer 상태 감지: 입력란 생략 시 업무용 이메일 입력칸 노출
  function evaluateOfferMode() {
    var sfOffer = document.querySelector('sf-offer');
    if (!sfOffer || sfOffer.classList.contains('hidden') || sfOffer.offsetHeight === 0) return false;

    var height = sfOffer.offsetHeight;
    var hasInputs = hasVisibleInputsInOffer(sfOffer.shadowRoot || sfOffer);
    var collapsed = height < 260 && !hasInputs;

    isKnownVisitorMode = collapsed;
    if (fallbackBox) fallbackBox.hidden = !collapsed;
    if (normalGuide) normalGuide.hidden = collapsed;
    return true;
  }

  function watchOfferState() {
    var attempts = 0;
    var timer = setInterval(function () {
      attempts++;
      evaluateOfferMode();
      if (attempts > 24) clearInterval(timer);
    }, 500);

    var sfOffer = document.querySelector('sf-offer');
    if (sfOffer && window.ResizeObserver) {
      var ro = new ResizeObserver(function () {
        evaluateOfferMode();
      });
      ro.observe(sfOffer);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', watchOfferState);
  } else {
    watchOfferState();
  }

  // 4) 설문 조건부 분기 및 상호 배타 체크박스 처리
  function getRadioValue(name, otherInputName) {
    var selected = formContainer.querySelector('input[name="' + name + '"]:checked');
    if (!selected) return '';
    if (selected.value === '기타' && otherInputName) {
      var otherEl = formContainer.querySelector('input[name="' + otherInputName + '"]');
      var otherText = otherEl ? otherEl.value.trim() : '';
      return otherText ? '기타(' + otherText + ')' : '기타';
    }
    return selected.value;
  }

  function getCheckedValues(name, otherInputName) {
    var checked = Array.prototype.slice.call(
      formContainer.querySelectorAll('input[name="' + name + '"]:checked')
    );
    return checked
      .map(function (el) {
        if (el.value === '기타' && otherInputName) {
          var otherEl = formContainer.querySelector('input[name="' + otherInputName + '"]');
          var otherText = otherEl ? otherEl.value.trim() : '';
          return otherText ? '기타(' + otherText + ')' : '기타';
        }
        return el.value;
      })
      .join(', ');
  }

  function clearInputs(container) {
    if (!container) return;
    var inputs = container.querySelectorAll('input');
    for (var i = 0; i < inputs.length; i++) {
      if (inputs[i].type === 'checkbox' || inputs[i].type === 'radio') {
        inputs[i].checked = false;
      } else {
        inputs[i].value = '';
      }
    }
  }

  function syncConditionalQuestions() {
    var q1Val = getRadioValue('q1_usage');
    var showQ2 = q1Val === '사용 중';

    if (q2Block) {
      q2Block.classList.toggle('is-visible', showQ2);
      if (!showQ2) clearInputs(q2Block);
    }

    var q2Val = getRadioValue('q2_level');
    var showQ2Sub = showQ2 && q2Val === '잘 활용하지 않음';

    if (q2SubBlock) {
      q2SubBlock.classList.toggle('is-visible', showQ2Sub);
      if (!showQ2Sub) clearInputs(q2SubBlock);
    }
  }

  function handleExclusiveCheckbox(target) {
    if (!target || target.type !== 'checkbox' || !target.checked) return;
    var group = formContainer.querySelectorAll('input[name="' + target.name + '"]');
    var isExclusive = target.getAttribute('data-exclusive') === 'true';

    for (var i = 0; i < group.length; i++) {
      var item = group[i];
      if (item === target) continue;
      if (isExclusive || item.getAttribute('data-exclusive') === 'true') {
        item.checked = false;
      }
    }
  }

  formContainer.addEventListener('input', function (e) {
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

  formContainer.addEventListener('change', function (e) {
    clearError();
    if (e.target.name === 'q1_usage' || e.target.name === 'q2_level') {
      syncConditionalQuestions();
    }
    if (e.target.type === 'checkbox') {
      handleExclusiveCheckbox(e.target);
    }
  });

  function getFinalEmail() {
    if (isKnownVisitorMode && fallbackInput) {
      return fallbackInput.value.trim();
    }
    if (capturedLead.email) {
      return capturedLead.email.trim();
    }
    var sfOffer = document.querySelector('sf-offer');
    return sfOffer ? findEmailDeep(sfOffer.shadowRoot || sfOffer) : '';
  }

  // 5) 설문 필수 문항 및 업무용 이메일 검증
  function validateSurveyQuestions() {
    if (!getRadioValue('user_division')) {
      showError('소속 부문(DX / DS / 기타)을 선택해 주세요.', formContainer.querySelector('[data-question="소속"]'));
      return false;
    }

    var q1 = getRadioValue('q1_usage');
    if (!q1) {
      showError('1번 문항에 응답해 주세요.', formContainer.querySelector('[data-question="Q1"]'));
      return false;
    }

    if (q1 === '사용 중') {
      var q2 = getRadioValue('q2_level');
      if (!q2) {
        showError('2번 문항에 응답해 주세요.', q2Block);
        return false;
      }
      if (q2 === '잘 활용하지 않음' && !getCheckedValues('q2_sub_reason[]')) {
        showError('2-1번 문항(활용이 제한적인 이유)을 하나 이상 선택해 주세요.', q2SubBlock);
        return false;
      }
    }

    if (!getCheckedValues('q3_pain_points[]')) {
      showError('3번 문항을 하나 이상 선택해 주세요.', formContainer.querySelector('[data-question="Q3"]'));
      return false;
    }
    if (!getCheckedValues('q4_llm_tools[]')) {
      showError('4번 문항을 하나 이상 선택해 주세요.', formContainer.querySelector('[data-question="Q4"]'));
      return false;
    }
    if (!getRadioValue('q5_data_scope')) {
      showError('5번 문항에 응답해 주세요.', formContainer.querySelector('[data-question="Q5"]'));
      return false;
    }
    if (!getRadioValue('q6_token_mgmt')) {
      showError('6번 문항에 응답해 주세요.', formContainer.querySelector('[data-question="Q6"]'));
      return false;
    }
    if (!getCheckedValues('q7_support[]')) {
      showError('7번 문항을 하나 이상 선택해 주세요.', formContainer.querySelector('[data-question="Q7"]'));
      return false;
    }

    var emailVal = getFinalEmail();

    if (isKnownVisitorMode) {
      if (!isValidEmail(emailVal)) {
        if (fallbackInput) fallbackInput.classList.add('is-invalid');
        showError('업무용 이메일 주소를 정확히 입력해 주세요.', fallbackInput);
        return false;
      }
      if (isPersonalOrDisallowedEmail(emailVal)) {
        if (fallbackInput) fallbackInput.classList.add('is-invalid');
        showError('개인 이메일(네이버, 지메일 등)은 사용할 수 없습니다. 업무용 이메일 주소를 입력해 주세요.', fallbackInput);
        return false;
      }
    } else if (emailVal && isPersonalOrDisallowedEmail(emailVal)) {
      showError('개인 이메일(네이버, 지메일 등)은 사용할 수 없습니다. 아래 양식에 업무용 이메일 주소를 입력해 주세요.', errorBox);
      return false;
    }

    return true;
  }

  // 6) 구글 시트 전송
  function sendSurveyToSheet() {
    if (!GAS_URL) return;

    var email = getFinalEmail();
    if (!isValidEmail(email) || isPersonalOrDisallowedEmail(email)) return;

    var fullName = ((capturedLead.lastName || '') + (capturedLead.firstName || '')).trim();
    var payload = {
      name: fullName,
      division: getRadioValue('user_division', 'user_division_other'),
      department: capturedLead.department || '',
      email: email,
      phone: capturedLead.phone || '',
      q1: getRadioValue('q1_usage'),
      q2: getRadioValue('q2_level'),
      q2_sub: getCheckedValues('q2_sub_reason[]', 'q2_sub_reason_other'),
      q3: getCheckedValues('q3_pain_points[]', 'q3_pain_points_other'),
      q4: getCheckedValues('q4_llm_tools[]', 'q4_llm_tools_other'),
      q5: getRadioValue('q5_data_scope'),
      q6: getRadioValue('q6_token_mgmt', 'q6_token_mgmt_other'),
      q7: getCheckedValues('q7_support[]')
    };

    var bodyStr = JSON.stringify(payload);
    if (isSent && lastSentSignature === bodyStr) return;

    isSent = true;
    lastSentSignature = bodyStr;

    if (navigator.sendBeacon) {
      var blob = new Blob([bodyStr], { type: 'text/plain;charset=utf-8' });
      if (navigator.sendBeacon(GAS_URL, blob)) return;
    }

    fetch(GAS_URL, {
      method: 'POST',
      mode: 'no-cors',
      keepalive: true,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: bodyStr
    }).catch(function () {
      isSent = false;
    });
  }

  // 7) 하단 sf-offer '설문 제출하기' 클릭 감지 및 검증 연동
  document.addEventListener(
    'click',
    function (e) {
      var path = e.composedPath ? e.composedPath() : [e.target];
      var clickedInsideOffer = false;
      var isSubmitTriggered = false;

      for (var i = 0; i < path.length; i++) {
        var node = path[i];
        if (!node || !node.tagName) continue;

        var tag = node.tagName.toLowerCase();
        if (tag === 'sf-offer' || (node.classList && node.classList.contains('offer--blade'))) {
          clickedInsideOffer = true;
        }

        var text = (node.textContent || '').trim();
        var ariaLabel = node.getAttribute ? (node.getAttribute('aria-label') || '') : '';
        var type = node.getAttribute ? (node.getAttribute('type') || '') : '';
        var role = node.getAttribute ? (node.getAttribute('role') || '') : '';

        var isButtonLike =
          tag === 'button' ||
          tag === 'input' ||
          tag === 'a' ||
          tag.indexOf('button') !== -1 ||
          role === 'button';

        var isSubmitText =
          (text.length > 0 && text.length < 30 && text.indexOf('설문 제출하기') !== -1) ||
          ariaLabel.indexOf('설문 제출하기') !== -1 ||
          type === 'submit';

        if (isButtonLike && isSubmitText && !formContainer.contains(node)) {
          isSubmitTriggered = true;
          break;
        }
      }

      if (!isSubmitTriggered && clickedInsideOffer) {
        var sfOffer = document.querySelector('sf-offer');
        if (sfOffer && sfOffer.offsetHeight > 0 && sfOffer.offsetHeight < 260) {
          isSubmitTriggered = true;
        }
      }

      if (isSubmitTriggered) {
        evaluateOfferMode();

        if (!validateSurveyQuestions()) {
          e.preventDefault();
          e.stopPropagation();
          if (e.stopImmediatePropagation) e.stopImmediatePropagation();
          return;
        }

        clearError();
        offerClicked = true;
        sendSurveyToSheet();
      }
    },
    true
  );

  window.addEventListener('pagehide', function () {
    if (offerClicked && !isSent) {
      sendSurveyToSheet();
    }
  });

  syncConditionalQuestions();
})();