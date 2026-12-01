package br.com.blocolab.controller;

import br.com.blocolab.dto.ApiDtos.BlockHashRequest;
import br.com.blocolab.dto.ApiDtos.BlockHashResponse;
import br.com.blocolab.dto.ApiDtos.ChainInspectRequest;
import br.com.blocolab.dto.ApiDtos.ChainResponse;
import br.com.blocolab.dto.ApiDtos.HashRequest;
import br.com.blocolab.dto.ApiDtos.HashResponse;
import br.com.blocolab.dto.ApiDtos.InspectedBlockDto;
import br.com.blocolab.service.BlockchainService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/blockchain")
public class BlockchainController {

    private final BlockchainService blockchainService;

    public BlockchainController(BlockchainService blockchainService) {
        this.blockchainService = blockchainService;
    }

    @PostMapping("/hash")
    public HashResponse calculateHash(@Valid @RequestBody HashRequest request) {
        return blockchainService.calculateHash(request.text(), request.referenceHash());
    }

    @PostMapping("/block")
    public BlockHashResponse calculateBlockHash(@Valid @RequestBody BlockHashRequest request) {
        return blockchainService.calculateBlockHash(request);
    }

    @GetMapping("/chain/default")
    public ChainResponse getDefaultChain() {
        return blockchainService.createDefaultChain();
    }

    @PostMapping("/chain/inspect")
    public List<InspectedBlockDto> inspectChain(@Valid @RequestBody ChainInspectRequest request) {
        return blockchainService.inspectChain(request.blocks());
    }
}
