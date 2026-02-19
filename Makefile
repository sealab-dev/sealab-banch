# sealab-bench 루트 Makefile
# 사용법: make sealog-<action>
# 예시:   make sealog-up / make sealog-test-login

# ══════════════════════════════════════════════
# SEALOG
# ══════════════════════════════════════════════
sealog-%:
	$(MAKE) -f projects/sealog/sealog.mk $*

# ══════════════════════════════════════════════
# 새 프로젝트 추가 시 아래처럼 추가
# seachat-%:
#     $(MAKE) -f projects/seachat/seachat.mk $*
# ══════════════════════════════════════════════

.PHONY: sealog-%