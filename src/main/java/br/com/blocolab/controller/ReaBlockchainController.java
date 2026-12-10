package br.com.blocolab.controller;

import br.com.blocolab.service.ReaBlockchainService;
import br.com.blocolab.service.ReaBlockchainService.AvalancheHashRequest;
import br.com.blocolab.service.ReaBlockchainService.AvalancheHashResponse;
import br.com.blocolab.service.ReaBlockchainService.ChainEvaluateRequest;
import br.com.blocolab.service.ReaBlockchainService.ChainMineRequest;
import br.com.blocolab.service.ReaBlockchainService.DistributedEvaluateRequest;
import br.com.blocolab.service.ReaBlockchainService.DistributedEvaluationResponse;
import br.com.blocolab.service.ReaBlockchainService.EvaluatedChainResponse;
import br.com.blocolab.service.ReaBlockchainService.SingleBlockInspectRequest;
import br.com.blocolab.service.ReaBlockchainService.SingleBlockMineRequest;
import br.com.blocolab.service.ReaBlockchainService.SingleBlockResponse;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/rea")
public class ReaBlockchainController {

    private final ReaBlockchainService reaService;

    public ReaBlockchainController(ReaBlockchainService reaService) {
        this.reaService = reaService;
    }

    @PostMapping("/hash")
    public AvalancheHashResponse evaluateHash(@Valid @RequestBody AvalancheHashRequest request) {
        return reaService.evaluateHashAvalanche(request.text(), request.referenceHash());
    }

    @GetMapping("/block/default")
    public SingleBlockResponse getDefaultBlock() {
        return reaService.getDefaultSingleBlock();
    }

    @PostMapping("/block/inspect")
    public SingleBlockResponse inspectBlock(@Valid @RequestBody SingleBlockInspectRequest request) {
        int diff = request.difficulty() != null ? request.difficulty() : ReaBlockchainService.DEFAULT_DIFFICULTY;
        return reaService.inspectSingleBlock(request.blockNumber(), request.nonce(), request.data(), diff);
    }

    @PostMapping("/block/mine")
    public SingleBlockResponse mineBlock(@Valid @RequestBody SingleBlockMineRequest request) {
        int diff = request.difficulty() != null ? request.difficulty() : ReaBlockchainService.DEFAULT_DIFFICULTY;
        return reaService.mineSingleBlock(request.blockNumber(), request.data(), diff);
    }

    @GetMapping("/chain/default")
    public EvaluatedChainResponse getDefaultChain() {
        return reaService.getDefaultChain();
    }

    @PostMapping("/chain/evaluate")
    public EvaluatedChainResponse evaluateChain(@Valid @RequestBody ChainEvaluateRequest request) {
        int diff = request.difficulty() != null ? request.difficulty() : ReaBlockchainService.DEFAULT_DIFFICULTY;
        boolean balances = Boolean.TRUE.equals(request.enforceBalances());
        return reaService.evaluateChain(request.blocks(), diff, balances);
    }

    @PostMapping("/chain/mine")
    public EvaluatedChainResponse mineChainBlock(@Valid @RequestBody ChainMineRequest request) {
        int diff = request.difficulty() != null ? request.difficulty() : ReaBlockchainService.DEFAULT_DIFFICULTY;
        boolean cascade = Boolean.TRUE.equals(request.cascade());
        boolean balances = Boolean.TRUE.equals(request.enforceBalances());
        return reaService.mineInChain(request.blocks(), request.targetIndex(), cascade, diff, balances);
    }

    @GetMapping("/distributed/default")
    public DistributedEvaluationResponse getDefaultDistributed() {
        return reaService.getDefaultDistributed();
    }

    @GetMapping("/tokens/default")
    public DistributedEvaluationResponse getDefaultTokens() {
        return reaService.getDefaultTokens();
    }

    @GetMapping("/coinbase/default")
    public DistributedEvaluationResponse getDefaultCoinbase() {
        return reaService.getDefaultCoinbase();
    }

    @PostMapping("/distributed/evaluate")
    public DistributedEvaluationResponse evaluateDistributed(@Valid @RequestBody DistributedEvaluateRequest request) {
        int diff = request.difficulty() != null ? request.difficulty() : ReaBlockchainService.DEFAULT_DIFFICULTY;
        boolean balances = Boolean.TRUE.equals(request.enforceBalances());
        return reaService.evaluateDistributed(request.peers(), diff, balances);
    }
}
