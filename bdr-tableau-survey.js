(function () {
  var GAS_URL = 'https://script.google.com/macros/s/AKfycbwNhMfoW9YrEsoMb85b6PnVs4Pj5rEeVNNmWyJ9bk2wL7dmkPFSYSbfW77vD9-WDO6Sog/exec';

  var formContainer = document.getElementById('obSurveyForm');
  if (!formContainer) return;

  var errorBox = document.getElementById('obFormError');
  var q4LimitNotice = document.getElementById('obQ4LimitNotice');
  var normalGuide = document.getElementById('obNormalStepGuide');
  var fallbackBox = document.getElementById('obFallbackEmailBox');
  var fallbackInput = document.getElementById('obFallbackEmailInput');

  var isSent = false;
  var lastSentSignature = '';
  var offerClicked = false;
  var isKnownVisitorMode = false;

  var capturedLead = {
    lastName: '',
    firstName: '',
    company: '',
    department: '',
    jobLevel: '',
    email: '',
    phone: ''
  };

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
    if (fallbackInput) {
      fallbackInput.classList.remove('is-invalid');
    }
  }

  // 1) 하단 sf-offer 웹폼 입력값 실시간 캡처
  function captureFromOfferEvent(e) {
    var path = e.composedPath ? e.composedPath() : [e.target];
    var el = path[0];
    if (!el || (el.tagName !== 'INPUT' && el.tagName !== 'SELECT')) return;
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
      if (isValidEmail(val)) capturedLead.email = val;
    } else if (meta.indexOf('lastname') !== -1 || el.name === 'lastName') {
      capturedLead.lastName = val;
    } else if (meta.indexOf('firstname') !== -1 || el.name === 'firstName') {
      capturedLead.firstName = val;
    } else if (meta.indexOf('company') !== -1 || meta.indexOf('회사') !== -1) {
      capturedLead.company = val;
    } else if (meta.indexOf('department') !== -1 || meta.indexOf('부서') !== -1) {
      capturedLead.department = val;
    } else if (meta.indexOf('joblevel') !== -1 || meta.indexOf('직급') !== -1 || meta.indexOf('직책') !== -1) {
      capturedLead.jobLevel = val;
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

  // 3) sf-offer 상태 감지 (버튼만 노출 시 이메일 입력칸 표시)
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

  // 4) 상호 배타 체크박스 + Q4 최대 3개 선택 제한
  function handleCheckboxRules(target) {
    if (!target || target.type !== 'checkbox') return;

    var group = formContainer.querySelectorAll('input[name="' + target.name + '"]');
    var isExclusive = target.getAttribute('data-exclusive') === 'true';

    if (target.checked) {
      for (var i = 0; i < group.length; i++) {
        var item = group[i];
        if (item === target) continue;
        if (isExclusive || item.getAttribute('data-exclusive') === 'true') {
          item.checked = false;
        }
      }
    }

    var fieldset = target.closest('fieldset[data-max-select]');
    if (fieldset) {
      var maxSelect = parseInt(fieldset.getAttribute('data-max-select'), 10);
      var checkedCount = fieldset.querySelectorAll('input[type="checkbox"]:checked').length;

      if (checkedCount > maxSelect) {
        target.checked = false;
        if (q4LimitNotice) {
          q4LimitNotice.textContent = '최대 ' + maxSelect + '개까지 선택할 수 있습니다.';
          q4LimitNotice.classList.add('is-active');
        }
      } else if (q4LimitNotice) {
        q4LimitNotice.textContent = '';
        q4LimitNotice.classList.remove('is-active');
      }
    }
  }

  formContainer.addEventListener('input', function (e) {
    clearError();
    if (e.target && e.target.classList.contains('ob-survey-other-input')) {
      var label = e.target.closest('label');
      var control = label ? label.querySelector('input[type="checkbox"], input[type="radio"]') : null;
      if (control && e.target.value.trim() !== '') {
        control.checked = true;
        handleCheckboxRules(control);
      }
    }
  });

  formContainer.addEventListener('change', function (e) {
    clearError();
    if (e.target.type === 'checkbox') {
      handleCheckboxRules(e.target);
    }
  });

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

  // 5) 필수 문항 검증
  function validateSurveyQuestions() {
    if (!getCheckedValues('q1_data_domain[]')) {
      showError('1번 문항(분석 데이터 영역)을 하나 이상 선택해 주세요.', formContainer.querySelector('[data-question="Q1"]'));
      return false;
    }
    if (!getCheckedValues('q2_tools[]')) {
      showError('2번 문항(활용 중인 분석 도구)을 하나 이상 선택해 주세요.', formContainer.querySelector('[data-question="Q2"]'));
      return false;
    }
    if (!getCheckedValues('q3_pain_points[]')) {
      showError('3번 문항(데이터 분석 불편 사항)을 하나 이상 선택해 주세요.', formContainer.querySelector('[data-question="Q3"]'));
      return false;
    }
    if (!getCheckedValues('q4_goals[]')) {
      showError('4번 문항(2027년 추진 과제)을 하나 이상 선택해 주세요.', formContainer.querySelector('[data-question="Q4"]'));
      return false;
    }
    if (!getCheckedValues('q5_support[]')) {
      showError('5번 문항(희망 지원 내용)을 하나 이상 선택해 주세요.', formContainer.querySelector('[data-question="Q5"]'));
      return false;
    }

    if (isKnownVisitorMode) {
      var emailVal = getFinalEmail();
      if (!isValidEmail(emailVal)) {
        if (fallbackInput) fallbackInput.classList.add('is-invalid');
        showError('유효한 이메일 주소를 입력해 주세요.', fallbackInput);
        return false;
      }
    }

    return true;
  }

  // 6) 구글 시트 전송
  function sendSurveyToSheet() {
    if (!GAS_URL) return;

    var fullName = ((capturedLead.lastName || '') + (capturedLead.firstName || '')).trim();
    var payload = {
      name: fullName,
      company: capturedLead.company || '',
      department: capturedLead.department || '',
      jobLevel: capturedLead.jobLevel || '',
      email: getFinalEmail(),
      phone: capturedLead.phone || '',
      q1: getCheckedValues('q1_data_domain[]', 'q1_data_domain_other'),
      q2: getCheckedValues('q2_tools[]', 'q2_tools_other'),
      q3: getCheckedValues('q3_pain_points[]', 'q3_pain_points_other'),
      q4: getCheckedValues('q4_goals[]', 'q4_goals_other'),
      q5: getCheckedValues('q5_support[]', 'q5_support_other')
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

  // 7) 하단 sf-offer '설문 제출하기' 클릭 감지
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
})();